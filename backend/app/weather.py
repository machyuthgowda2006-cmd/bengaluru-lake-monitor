"""Rain forecasts and current conditions for each lake from Open-Meteo, kept in a local cache (add-on B1).

The only code in the app that uses the internet, and only when an analyst asks for a refresh. Every
read comes from the cache file, so the app keeps working offline and always says how old the forecast is.

What this does NOT do: it does not predict floods. A rain category is the forecast amount put into IMD's
24-hour bands; whether a lake or street floods depends on drains, inflows and lake levels, which this
project does not measure. Official warnings come only from IMD, KSNDMC and KSDMA (linked, never generated).
"""
from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

import httpx

from .config import DERIVED_DIR

FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
SOURCE = "Open-Meteo forecast API (global models: DWD ICON, NOAA GFS, ECMWF IFS)"
LICENCE = "Weather data by Open-Meteo.com, CC BY 4.0"
CACHE_PATH = DERIVED_DIR / "weather_forecast.json"
FORECAST_DAYS = 7            # Open-Meteo's default range; later days are less certain than the first ones
TIMEOUT_S = 10
CURRENT_FOR_HOURS = 3        # older than this, the forecast is shown as a saved copy, never as current
MIN_REFRESH_MINUTES = 10     # the free API asks for fair use; a newer forecast is not fetched again
CONDITIONS_NOW_MINUTES = 60  # current conditions older than this are shown as "at <time>", never as "now"

# Current conditions, fetched in the same request as the forecast (Open-Meteo: 15-minutely model data).
CURRENT_VARS = ("temperature_2m", "relative_humidity_2m", "apparent_temperature", "precipitation", "weather_code",
                "cloud_cover", "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m")
EXPECTED_UNITS = {"temperature_2m": "°C", "apparent_temperature": "°C", "precipitation": "mm",
                  "wind_speed_10m": "km/h", "wind_gusts_10m": "km/h"}
# WMO weather codes as Open-Meteo's documentation names them.
WMO_TEXT = {0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Depositing rime fog",
            51: "Light drizzle", 53: "Moderate drizzle", 55: "Dense drizzle", 56: "Light freezing drizzle",
            57: "Dense freezing drizzle", 61: "Slight rain", 63: "Moderate rain", 65: "Heavy rain",
            66: "Light freezing rain", 67: "Heavy freezing rain", 71: "Slight snowfall", 73: "Moderate snowfall",
            75: "Heavy snowfall", 77: "Snow grains", 80: "Slight rain showers", 81: "Moderate rain showers",
            82: "Violent rain showers", 85: "Slight snow showers", 86: "Heavy snow showers", 95: "Thunderstorm",
            96: "Thunderstorm with slight hail", 97: "Heavy thunderstorm", 99: "Thunderstorm with heavy hail"}

# IMD 24-hour rainfall terms (Standard Operating Procedure, Weather Forecasting and Warning, 2021).
# Only the bands from "heavy" up are used: those are the ones IMD issues heavy-rainfall warnings for.
IMD_BANDS = ((204.5, "Extremely heavy"), (115.6, "Very heavy"), (64.5, "Heavy"))
IMD_REFERENCE = "IMD Standard Operating Procedure, Weather Forecasting and Warning (2021)"
OFFICIAL_SOURCES = [
    {"name": "India Meteorological Department (IMD), Meteorological Centre Bengaluru (Karnataka)", "url": "https://mausam.imd.gov.in/bengaluru/"},
    {"name": "Karnataka State Natural Disaster Monitoring Centre (KSNDMC)", "url": "https://www.ksndmc.org/"},
    {"name": "Karnataka State Disaster Management Authority (KSDMA)", "url": "https://ksdma.karnataka.gov.in/"},
]


class ForecastError(Exception):
    """The forecast could not be fetched or did not look like an Open-Meteo reply."""


def imd_category(mm: float | None) -> str | None:
    """IMD category for a 24-hour amount, or None below 'heavy' (64.5 mm) or when there is no value."""
    if mm is None:
        return None
    return next((name for low, name in IMD_BANDS if mm >= low), None)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def fetch(lakes: list[dict], get: Callable[..., httpx.Response] | None = None, now: datetime | None = None) -> dict:
    """One Open-Meteo request for every lake. `lakes`: dicts with lake_id, name, lat, lon."""
    get = get or httpx.get
    if not lakes:
        raise ForecastError("No lakes to fetch a forecast for.")
    params = {
        "latitude": ",".join(f"{l['lat']:.4f}" for l in lakes),
        "longitude": ",".join(f"{l['lon']:.4f}" for l in lakes),
        "daily": "precipitation_sum,precipitation_probability_max",
        "current": ",".join(CURRENT_VARS),
        "timezone": "Asia/Kolkata",
        "forecast_days": FORECAST_DAYS,
    }
    try:
        res = get(FORECAST_URL, params=params, timeout=TIMEOUT_S)
    except httpx.HTTPError as e:
        raise ForecastError(f"Open-Meteo could not be reached ({type(e).__name__}). Is the laptop online?") from e
    try:
        body = res.json()
    except ValueError:
        raise ForecastError(f"Open-Meteo sent HTTP {res.status_code} without a JSON body.") from None
    if res.status_code != 200 or (isinstance(body, dict) and body.get("error")):
        reason = body.get("reason") if isinstance(body, dict) else None
        raise ForecastError(f"Open-Meteo refused the request (HTTP {res.status_code}): {reason or 'no reason given'}")
    places = body if isinstance(body, list) else [body]  # one location comes back as an object, several as a list
    if len(places) != len(lakes):
        raise ForecastError(f"Open-Meteo sent {len(places)} forecasts for {len(lakes)} lakes.")
    return {
        "fetched_at": (now or utc_now()).isoformat(timespec="seconds"),
        "source": SOURCE,
        "source_url": FORECAST_URL,
        "licence": LICENCE,
        "timezone": "Asia/Kolkata",
        "lakes": [_lake_forecast(lake, place) for lake, place in zip(lakes, places)],
    }


def _lake_forecast(lake: dict, place: dict) -> dict:
    try:
        daily = place["daily"]
        days = [{"date": d, "rain_mm": mm, "chance_pct": pct}
                for d, mm, pct in zip(daily["time"], daily["precipitation_sum"], daily["precipitation_probability_max"],
                                      strict=True)]
        units = place["daily_units"]["precipitation_sum"]
    except (KeyError, TypeError, ValueError) as e:
        raise ForecastError(f"Open-Meteo's reply for {lake['name']} is missing daily rainfall ({e}).") from None
    if units != "mm":
        raise ForecastError(f"Open-Meteo sent rainfall in {units!r}, expected mm.")
    return {
        "lake_id": lake["lake_id"],
        "name": lake["name"],
        # the model grid point the forecast is for, which can be a few km from the lake
        "grid_lat": place.get("latitude"),
        "grid_lon": place.get("longitude"),
        "days": days,
        "now": _conditions(lake, place),
    }


def _conditions(lake: dict, place: dict) -> dict:
    """Current conditions at the lake's grid point. `time` is when the values are valid, in India time."""
    try:
        cur, units = place["current"], place["current_units"]
        values = {v: cur[v] for v in CURRENT_VARS}
        when = cur["time"]
    except (KeyError, TypeError) as e:
        raise ForecastError(f"Open-Meteo's reply for {lake['name']} is missing current conditions ({e}).") from None
    for var, unit in EXPECTED_UNITS.items():
        if units.get(var) != unit:
            raise ForecastError(f"Open-Meteo sent {var} in {units.get(var)!r}, expected {unit}.")
    code = values["weather_code"]
    return {
        "time": f"{when}+05:30",  # the request asks for Asia/Kolkata, and Open-Meteo gives local time without offset
        "condition": WMO_TEXT.get(code, f"Weather code {code}") if code is not None else None,
        "temp_c": values["temperature_2m"],
        "feels_c": values["apparent_temperature"],
        "humidity_pct": values["relative_humidity_2m"],
        "rain_mm": values["precipitation"],
        "cloud_pct": values["cloud_cover"],
        "wind_kmh": values["wind_speed_10m"],
        "wind_from_deg": values["wind_direction_10m"],
        "gust_kmh": values["wind_gusts_10m"],
    }


def read_cache(path: Path | None = None) -> dict | None:
    """The saved forecast, or None if there is none yet. A damaged file is an error, not 'no forecast'."""
    path = path or CACHE_PATH
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def write_cache(forecast: dict, path: Path | None = None) -> None:
    """Write next to the old file, then swap, so a failed write never leaves half a forecast."""
    path = path or CACHE_PATH
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(forecast, indent=1), encoding="utf-8")
    os.replace(tmp, path)


def age_minutes(forecast: dict, now: datetime | None = None) -> int:
    fetched = datetime.fromisoformat(forecast["fetched_at"])
    return max(0, int(((now or utc_now()) - fetched).total_seconds() // 60))


def view(forecast: dict | None, now: datetime | None = None) -> dict:
    """What the API returns: the forecast, how old it is, whether it may be called current, and advisories."""
    base = {
        "imd_bands": [{"name": n, "from_mm": low} for low, n in reversed(IMD_BANDS)],
        "imd_reference": IMD_REFERENCE,
        "official_sources": OFFICIAL_SOURCES,
        "current_for_hours": CURRENT_FOR_HOURS,
        "conditions_now_minutes": CONDITIONS_NOW_MINUTES,
    }
    if forecast is None:
        return {**base, "forecast": None, "age_minutes": None, "is_current": False, "conditions_are_now": False,
                "advisories": []}
    age = age_minutes(forecast, now)
    advisories = []
    for lake in forecast["lakes"]:
        for day in lake["days"]:
            category = imd_category(day["rain_mm"])
            if category:
                advisories.append({"lake_id": lake["lake_id"], "name": lake["name"], "date": day["date"],
                                   "rain_mm": day["rain_mm"], "chance_pct": day["chance_pct"], "category": category})
    return {**base, "forecast": forecast, "age_minutes": age, "is_current": age <= CURRENT_FOR_HOURS * 60,
            "conditions_are_now": age <= CONDITIONS_NOW_MINUTES, "advisories": advisories}
