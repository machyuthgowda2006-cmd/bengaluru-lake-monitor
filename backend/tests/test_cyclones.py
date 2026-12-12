"""Cyclones near India from GDACS. Every test runs offline: GDACS is replaced by fake replies."""
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from app import cyclones
from conftest import HDR, login

T0 = datetime(2026, 12, 11, 6, 0, tzinfo=timezone.utc)
BENGALURU = (77.62, 12.97)


@pytest.fixture(autouse=True)
def offline(tmp_path, monkeypatch):
    monkeypatch.setattr(cyclones, "CACHE_PATH", tmp_path / "cyclones.json")

    def no_network(*_a, **_k):
        raise AssertionError("a test tried to reach the internet")
    monkeypatch.setattr(cyclones.httpx, "get", no_network)


def event(eid, name, lon, lat, country="India", current="false", level="Red"):
    return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [lon, lat]},
            "properties": {"eventid": str(eid), "episodeid": "10", "eventname": name, "alertlevel": level,
                           "iscurrent": current, "fromdate": "2026-11-01T00:00:00", "todate": "2026-11-03T06:00:00",
                           "datemodified": "2026-11-04T06:01:20", "country": country, "source": "JTWC",
                           "severitydata": {"severitytext": "Tropical Storm (maximum wind speed of 83 km/h)"}}}


def track(*lines):
    feats = [{"type": "Feature", "geometry": {"type": "LineString", "coordinates": ln},
              "properties": {"Class": f"Line_Line_{i}"}} for i, ln in enumerate(lines)]
    feats.append({"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [0, 1], [0, 0]]]},
                  "properties": {"Class": "Poly_Red"}})
    return {"type": "FeatureCollection", "features": feats}


def fake_gdacs(events, tracks=None, status=200):
    calls = []

    def get(url, params, timeout):
        calls.append((url, params))
        req = httpx.Request("GET", url)
        if url == cyclones.EVENTS_URL:
            return httpx.Response(status, json={"type": "FeatureCollection", "features": events}, request=req)
        body = (tracks or {}).get(int(params["eventid"]))
        return httpx.Response(200 if body else 404, json=body or {}, request=req)
    get.calls = calls
    return get


def test_keeps_north_indian_ocean_storms_with_tracks_and_distance():
    get = fake_gdacs([event(1, "BAYSTORM-26", 80.2, 15.8), event(2, "PACIFIC-26", -110.0, 20.0, country="Mexico")],
                     tracks={1: track([[85.0, 14.0], [80.0, 13.0]])})
    data = cyclones.fetch(BENGALURU, get=get, now=T0)
    assert data["listed_worldwide"] == 2 and [s["name"] for s in data["storms"]] == ["BAYSTORM-26"]
    s = data["storms"][0]
    assert s["track"] == [[[85.0, 14.0], [80.0, 13.0]]]  # the wind-area polygon is left out
    assert s["severity_text"] == "Tropical Storm (maximum wind speed of 83 km/h)" and s["active"] is False
    assert 255 < s["closest_km"] < 265  # (80.0, 13.0) is about 260 km east of Bengaluru
    assert "eventid=1&episodeid=10" in s["report_url"]
    assert len(get.calls) == 2  # one list, one track: none for the Pacific storm


def test_a_missing_track_keeps_the_storm_and_says_why():
    data = cyclones.fetch(BENGALURU, get=fake_gdacs([event(1, "NOTRACK-26", 80.2, 15.8)]), now=T0)
    s = data["storms"][0]
    assert s["track"] == [] and "HTTP 404" in s["track_problem"] and s["closest_km"] > 0


def test_storms_hitting_india_count_even_with_a_point_outside_the_box():
    data = cyclones.fetch(BENGALURU, get=fake_gdacs([event(1, "FAR-26", 101.0, 10.0, country="India, Myanmar")]), now=T0)
    assert len(data["storms"]) == 1


def test_active_comes_from_gdacs_flag():
    data = cyclones.fetch(BENGALURU, get=fake_gdacs([event(1, "NOW-26", 85.0, 15.0, current="true")]), now=T0)
    assert data["storms"][0]["active"] is True


@pytest.mark.parametrize("get,message", [
    (fake_gdacs([], status=503), "HTTP 503"),
    (lambda *a, **k: httpx.Response(200, text="<html>", request=httpx.Request("GET", cyclones.EVENTS_URL)), "not JSON"),
    (lambda *a, **k: httpx.Response(200, json={"oops": 1}, request=httpx.Request("GET", cyclones.EVENTS_URL)), "expected form"),
])
def test_bad_replies_are_errors_not_an_empty_list(get, message):
    with pytest.raises(cyclones.CycloneError, match=message):
        cyclones.fetch(BENGALURU, get=get, now=T0)


def test_no_connection_says_so():
    def down(*_a, **_k):
        raise httpx.ConnectError("no route")
    with pytest.raises(cyclones.CycloneError, match="Is the laptop online"):
        cyclones.fetch(BENGALURU, get=down, now=T0)


def test_view_marks_old_lists_as_not_current():
    data = cyclones.fetch(BENGALURU, get=fake_gdacs([]), now=T0)
    assert cyclones.view(data, now=T0 + timedelta(hours=3))["is_current"] is True
    assert cyclones.view(data, now=T0 + timedelta(hours=3, minutes=1))["is_current"] is False
    empty = cyclones.view(None)
    assert empty["saved"] is None and "without review" in empty["terms"]


def test_distance_is_great_circle():
    assert round(cyclones.distance_km((77.59, 12.97), (80.27, 13.08))) in range(285, 295)  # Bengaluru to Chennai


# --- API ---

def test_reading_needs_no_sign_in_and_no_network(client):
    r = client.get("/api/cyclones")
    assert r.status_code == 200 and r.json()["saved"] is None


def test_only_analysts_can_check(client, users):
    assert client.post("/api/cyclones/refresh", headers=HDR).status_code == 401
    assert login(client, "viewer").post("/api/cyclones/refresh", headers=HDR).status_code == 403
    assert login(client, "analyst").post("/api/cyclones/refresh").status_code == 403  # no app header (CSRF)


def test_check_saves_the_list_and_is_audited(client, users, monkeypatch):
    get = fake_gdacs([event(1, "BAYSTORM-26", 80.2, 15.8)], tracks={1: track([[85.0, 14.0], [80.0, 13.0]])})
    monkeypatch.setattr(cyclones.httpx, "get", get)
    analyst = login(client, "analyst")
    r = analyst.post("/api/cyclones/refresh", headers=HDR)
    assert r.status_code == 200 and r.json()["refreshed"] is True
    assert client.get("/api/cyclones").json()["saved"]["storms"][0]["name"] == "BAYSTORM-26"
    assert "cyclones_refresh" in [e["action"] for e in login(client, "admin").get("/api/audit?limit=5").json()]
    again = analyst.post("/api/cyclones/refresh", headers=HDR).json()  # under 10 minutes: kept, not fetched
    assert again["refreshed"] is False and len(get.calls) == 2


def test_a_failed_check_keeps_the_saved_list_and_is_audited(client, users, monkeypatch):
    cyclones.write_cache(cyclones.fetch(BENGALURU, get=fake_gdacs([]), now=T0))
    monkeypatch.setattr(cyclones.httpx, "get", fake_gdacs([], status=500))
    admin = login(client, "admin")
    r = admin.post("/api/cyclones/refresh", headers=HDR)
    assert r.status_code == 502 and "HTTP 500" in r.json()["detail"]
    assert client.get("/api/cyclones").json()["saved"]["fetched_at"] == T0.isoformat(timespec="seconds")
    assert "cyclones_refresh_failed" in [e["action"] for e in admin.get("/api/audit?limit=5").json()]
