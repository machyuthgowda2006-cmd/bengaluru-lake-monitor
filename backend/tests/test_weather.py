"""Rain forecasts (B1). Every test runs offline: Open-Meteo is replaced by a fake reply."""
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from app import weather
from conftest import HDR, login

T0 = datetime(2026, 12, 11, 6, 0, tzinfo=timezone.utc)


@pytest.fixture(autouse=True)
def offline(tmp_path, monkeypatch):
    """Each test gets its own cache file, and any real network call fails the test."""
    monkeypatch.setattr(weather, "CACHE_PATH", tmp_path / "weather_forecast.json")

    def no_network(*_a, **_k):
        raise AssertionError("a test tried to reach the internet")
    monkeypatch.setattr(weather.httpx, "get", no_network)


CURRENT_UNITS = {"time": "iso8601", "interval": "seconds", "temperature_2m": "°C", "relative_humidity_2m": "%",
                 "apparent_temperature": "°C", "precipitation": "mm", "weather_code": "wmo code", "cloud_cover": "%",
                 "wind_speed_10m": "km/h", "wind_direction_10m": "°", "wind_gusts_10m": "km/h"}
CURRENT = {"time": "2026-12-11T11:15", "interval": 900, "temperature_2m": 24.1, "relative_humidity_2m": 71,
           "apparent_temperature": 25.0, "precipitation": 0.4, "weather_code": 61, "cloud_cover": 90,
           "wind_speed_10m": 12.3, "wind_direction_10m": 250, "wind_gusts_10m": 30.2}


def place(rain, chance=(10, 20, 30), lat=12.9, lon=77.66, units="mm", current=None, current_units=None):
    return {"latitude": lat, "longitude": lon, "daily_units": {"precipitation_sum": units},
            "daily": {"time": ["2026-12-11", "2026-12-12", "2026-12-13"], "precipitation_sum": list(rain),
                      "precipitation_probability_max": list(chance)},
            "current": current or CURRENT, "current_units": current_units or CURRENT_UNITS}


def reply(body, status=200):
    return lambda *a, **k: httpx.Response(status, json=body, request=httpx.Request("GET", weather.FORECAST_URL))


LAKES = [{"lake_id": "a", "name": "Lake A", "lat": 12.93, "lon": 77.67},
         {"lake_id": "b", "name": "Lake B", "lat": 13.04, "lon": 77.59}]


@pytest.mark.parametrize("mm,expected", [(None, None), (0, None), (64.4, None), (64.5, "Heavy"), (115.5, "Heavy"),
                                         (115.6, "Very heavy"), (204.4, "Very heavy"), (204.5, "Extremely heavy")])
def test_imd_category_follows_the_imd_bands(mm, expected):
    assert weather.imd_category(mm) == expected


def test_fetch_asks_once_for_all_lakes_and_keeps_the_grid_point():
    seen = {}

    def get(url, params, timeout):
        seen.update(url=url, params=params, timeout=timeout)
        return reply([place((0, 70, 1)), place((2, 3, 4), lat=13.0, lon=77.6)])()
    f = weather.fetch(LAKES, get=get, now=T0)
    assert seen["url"] == weather.FORECAST_URL and seen["timeout"] == weather.TIMEOUT_S
    assert seen["params"]["latitude"] == "12.9300,13.0400" and seen["params"]["timezone"] == "Asia/Kolkata"
    assert f["fetched_at"] == "2026-12-11T06:00:00+00:00" and f["source_url"] == weather.FORECAST_URL
    assert f["lakes"][0]["days"][1] == {"date": "2026-12-12", "rain_mm": 70, "chance_pct": 20}
    assert (f["lakes"][1]["grid_lat"], f["lakes"][1]["grid_lon"]) == (13.0, 77.6)


def test_a_single_lake_reply_is_an_object_not_a_list():
    f = weather.fetch(LAKES[:1], get=reply(place((1, 2, 3))), now=T0)
    assert f["lakes"][0]["lake_id"] == "a"


@pytest.mark.parametrize("get,message", [
    (reply({"error": True, "reason": "bad variable"}, 400), "bad variable"),
    (reply([place((1, 2, 3))]), "1 forecasts for 2 lakes"),
    (reply([place((1, 2, 3), units="inch"), place((1, 2, 3))]), "expected mm"),
    (reply([{"latitude": 1}, place((1, 2, 3))]), "missing daily rainfall"),
])
def test_bad_replies_are_errors_not_empty_forecasts(get, message):
    with pytest.raises(weather.ForecastError, match=message):
        weather.fetch(LAKES, get=get)


def test_no_connection_says_so():
    def down(*a, **k):
        raise httpx.ConnectError("no route", request=httpx.Request("GET", weather.FORECAST_URL))
    with pytest.raises(weather.ForecastError, match="could not be reached"):
        weather.fetch(LAKES, get=down)


def test_view_marks_old_forecasts_as_not_current_and_lists_only_heavy_rain():
    f = weather.fetch(LAKES, get=reply([place((10, 64.5, 120)), place((0, 0, 0))]), now=T0)
    fresh = weather.view(f, now=T0 + timedelta(hours=2))
    assert fresh["is_current"] and fresh["age_minutes"] == 120
    assert [(a["lake_id"], a["date"], a["category"]) for a in fresh["advisories"]] == [
        ("a", "2026-12-12", "Heavy"), ("a", "2026-12-13", "Very heavy")]
    stale = weather.view(f, now=T0 + timedelta(hours=3, minutes=1))
    assert not stale["is_current"] and stale["advisories"] == fresh["advisories"]


def test_no_saved_forecast_is_reported_as_none():
    v = weather.view(weather.read_cache())
    assert v["forecast"] is None and not v["is_current"] and v["advisories"] == []
    assert {s["url"] for s in v["official_sources"]} >= {"https://www.ksndmc.org/"}


def _recent_actions(client):
    return [e["action"] for e in login(client, "admin").get("/api/audit?limit=5").json()]


# ---- API ---------------------------------------------------------------------------------------------------

def test_reading_needs_no_sign_in_and_no_network(client):
    r = client.get("/api/weather")
    assert r.status_code == 200 and r.json()["forecast"] is None


def test_only_analysts_can_refresh(client, users):
    assert client.post("/api/weather/refresh", headers=HDR).status_code == 401
    assert login(client, "viewer").post("/api/weather/refresh", headers=HDR).status_code == 403
    assert login(client, "analyst").post("/api/weather/refresh").status_code == 403  # no app header (CSRF)


def test_refresh_saves_a_forecast_for_every_lake_and_is_audited(client, users, monkeypatch):
    n = len(client.get("/api/lakes").json())
    monkeypatch.setattr(weather.httpx, "get", reply([place((1, 80, 2))] * n))
    analyst = login(client, "analyst")
    r = analyst.post("/api/weather/refresh", headers=HDR)
    assert r.status_code == 200 and r.json()["refreshed"] and len(r.json()["forecast"]["lakes"]) == n
    shown = client.get("/api/weather").json()
    assert shown["is_current"] and len(shown["advisories"]) == n
    assert "weather_refresh" in _recent_actions(client)

    # a second refresh within 10 minutes keeps the saved forecast and does not call Open-Meteo again
    monkeypatch.setattr(weather.httpx, "get", lambda *a, **k: pytest.fail("fetched again"))
    again = analyst.post("/api/weather/refresh", headers=HDR).json()
    assert not again["refreshed"] and again["forecast"]["fetched_at"] == shown["forecast"]["fetched_at"]


def test_a_failed_refresh_keeps_the_saved_forecast(client, users, monkeypatch):
    n = len(client.get("/api/lakes").json())
    old = weather.fetch([{"lake_id": str(i), "name": str(i), "lat": 13, "lon": 77.6} for i in range(n)],
                        get=reply([place((1, 2, 3))] * n), now=T0)
    weather.write_cache(old)
    monkeypatch.setattr(weather.httpx, "get", reply({"error": True, "reason": "server busy"}, 503))
    r = login(client, "analyst").post("/api/weather/refresh", headers=HDR)
    assert r.status_code == 502 and "server busy" in r.json()["detail"]
    kept = client.get("/api/weather").json()
    assert kept["forecast"]["fetched_at"] == old["fetched_at"] and not kept["is_current"]
    assert "weather_refresh_failed" in _recent_actions(client)


def test_current_conditions_come_in_the_same_request_with_their_valid_time():
    seen = {}

    def get(url, params, timeout):
        seen.update(params)
        return reply(place((1, 2, 3)))()
    now = weather.fetch(LAKES[:1], get=get, now=T0)["lakes"][0]["now"]
    assert seen["current"].split(",") == list(weather.CURRENT_VARS)
    assert now == {"time": "2026-12-11T11:15+05:30", "condition": "Slight rain", "temp_c": 24.1, "feels_c": 25.0,
                   "humidity_pct": 71, "rain_mm": 0.4, "cloud_pct": 90, "wind_kmh": 12.3, "wind_from_deg": 250,
                   "gust_kmh": 30.2}


def test_unknown_weather_codes_are_named_by_number_not_guessed():
    now = weather.fetch(LAKES[:1], get=reply(place((1, 2, 3), current={**CURRENT, "weather_code": 42})), now=T0)
    assert now["lakes"][0]["now"]["condition"] == "Weather code 42"


@pytest.mark.parametrize("bad", [{"current": None}, {"current_units": {**CURRENT_UNITS, "wind_speed_10m": "mph"}}])
def test_missing_or_wrongly_unitised_conditions_are_errors(bad):
    body = {**place((1, 2, 3)), **bad}
    if body["current"] is None:
        del body["current"]
    with pytest.raises(weather.ForecastError):
        weather.fetch(LAKES[:1], get=reply(body), now=T0)


def test_conditions_are_called_now_only_for_an_hour():
    f = weather.fetch(LAKES[:1], get=reply(place((1, 2, 3))), now=T0)
    assert weather.view(f, now=T0 + timedelta(minutes=60))["conditions_are_now"] is True
    later = weather.view(f, now=T0 + timedelta(minutes=61))
    assert later["conditions_are_now"] is False and later["is_current"] is True
    assert weather.view(None)["conditions_are_now"] is False


def test_asks_for_a_seven_day_forecast():
    sent = {}

    def get(url, params=None, timeout=None):
        sent.update(params)
        return reply(place((1, 2, 3)))()

    weather.fetch(LAKES[:1], get=get, now=T0)
    assert sent["forecast_days"] == 7
