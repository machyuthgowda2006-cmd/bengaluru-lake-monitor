"""Tropical cyclones near India from GDACS, kept in a local cache like the rain forecast.

GDACS (Global Disaster Alert and Coordination System, UN and European Commission) publishes its alerts openly. Its
terms say the cyclone alerts are automatic, not checked by people, and not to be used for decisions without
confirmation: the official source for the North Indian Ocean is IMD's Regional Specialised Meteorological Centre.
So this module only shows what GDACS published, word for word, with when it was fetched; it never rates danger
itself. Reading uses the cache; only an analyst's "check" goes online.
"""
from __future__ import annotations

import json
import math
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable

import httpx

from .config import DERIVED_DIR

EVENTS_URL = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH"
GEOMETRY_URL = "https://www.gdacs.org/gdacsapi/api/polygons/getgeometry"
SOURCE = "GDACS, Global Disaster Alert and Coordination System (United Nations and European Commission)"
SOURCE_SITE = "https://www.gdacs.org/"
GDACS_TERMS = ("GDACS cyclone alerts are produced automatically, without review by experts, and should not be used "
               "for decisions without confirmation from the official authorities.")
OFFICIAL_SOURCES = [
    {"name": "IMD Regional Specialised Meteorological Centre, New Delhi (official cyclone warnings for the North Indian Ocean)",
     "url": "https://rsmcnewdelhi.imd.gov.in/"},
]  # KSNDMC and KSDMA are already in the Rain page's official list
CACHE_PATH = DERIVED_DIR / "cyclones.json"
TIMEOUT_S = 15
CURRENT_FOR_HOURS = 3       # older than this, the list is a saved copy and "active" means "active when checked"
MIN_REFRESH_MINUTES = 10
MAX_TRACKS = 8              # one track request per storm; GDACS's list holds a few months of storms
# North Indian Ocean (Arabian Sea and Bay of Bengal), where storms that can reach Karnataka form.
REGION = {"west": 40.0, "east": 100.0, "south": -5.0, "north": 30.0}


class CycloneError(Exception):
    """GDACS could not be reached or its reply did not look like a GDACS reply."""


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _get_json(get: Callable[..., httpx.Response], url: str, params: dict) -> object:
    try:
        res = get(url, params=params, timeout=TIMEOUT_S)
    except httpx.HTTPError as e:
        raise CycloneError(f"GDACS could not be reached ({type(e).__name__}). Is the laptop online?") from e
    if res.status_code != 200:
        raise CycloneError(f"GDACS refused the request (HTTP {res.status_code}).")
    try:
        return res.json()
    except ValueError:
        raise CycloneError("GDACS sent a reply that is not JSON.") from None


def in_region(lon: float, lat: float) -> bool:
    return REGION["west"] <= lon <= REGION["east"] and REGION["south"] <= lat <= REGION["north"]


def distance_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Great-circle distance between two (lon, lat) points."""
    lon1, lat1, lon2, lat2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(h))


def _event(feature: dict) -> dict:
    p, coords = feature["properties"], feature["geometry"]["coordinates"]
    severity = p.get("severitydata") if isinstance(p.get("severitydata"), dict) else {}
    return {
        "event_id": int(p["eventid"]),
        "episode_id": int(p["episodeid"]),
        "name": p.get("eventname") or p.get("name"),
        "alert_level": p.get("alertlevel"),
        "active": str(p.get("iscurrent")).lower() == "true",
        "from": p.get("fromdate"),
        "to": p.get("todate"),
        "updated": p.get("datemodified"),
        "countries": p.get("country"),
        "severity_text": severity.get("severitytext"),
        "point": [float(coords[0]), float(coords[1])],
        "track_source": p.get("source"),
        "report_url": f"https://www.gdacs.org/report.aspx?eventid={p['eventid']}&episodeid={p['episodeid']}&eventtype=TC",
    }


def _track(get: Callable[..., httpx.Response], ev: dict) -> list[list[list[float]]]:
    """The storm's path as lines (GDACS features whose class starts with 'Line_'); wind areas are left out."""
    body = _get_json(get, GEOMETRY_URL, {"eventtype": "TC", "eventid": ev["event_id"], "episodeid": ev["episode_id"]})
    try:
        return [f["geometry"]["coordinates"] for f in body["features"]
                if str(f["properties"].get("Class", "")).startswith("Line_") and f["geometry"]["type"] == "LineString"]
    except (KeyError, TypeError) as e:
        raise CycloneError(f"GDACS's track for {ev['name']} is not in the expected form ({e}).") from None


def fetch(centre: tuple[float, float], get: Callable[..., httpx.Response] | None = None,
          now: datetime | None = None) -> dict:
    """Storms GDACS lists in the North Indian Ocean, with their tracks and closest distance to `centre` (lon, lat)."""
    get = get or httpx.get
    body = _get_json(get, EVENTS_URL, {"eventlist": "TC"})
    try:
        events = [_event(f) for f in body["features"]]
    except (KeyError, TypeError, ValueError, IndexError) as e:
        raise CycloneError(f"GDACS's storm list is not in the expected form ({e}).") from None
    near = [e for e in events if in_region(*e["point"]) or "india" in (e["countries"] or "").lower()][:MAX_TRACKS]
    for ev in near:
        try:
            ev["track"] = _track(get, ev)
        except CycloneError as e:
            ev["track"], ev["track_problem"] = [], str(e)
        points = [ev["point"], *(pt for line in ev["track"] for pt in line)]
        ev["closest_km"] = round(min(distance_km(centre, (pt[0], pt[1])) for pt in points))
    return {
        "fetched_at": (now or utc_now()).isoformat(timespec="seconds"),
        "source": SOURCE,
        "source_url": EVENTS_URL,
        "region": REGION,
        "listed_worldwide": len(events),
        "storms": near,
    }


def read_cache(path: Path | None = None) -> dict | None:
    path = path or CACHE_PATH
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def write_cache(data: dict, path: Path | None = None) -> None:
    path = path or CACHE_PATH
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=1), encoding="utf-8")
    os.replace(tmp, path)


def age_minutes(data: dict, now: datetime | None = None) -> int:
    fetched = datetime.fromisoformat(data["fetched_at"])
    return max(0, int(((now or utc_now()) - fetched).total_seconds() // 60))


def view(data: dict | None, now: datetime | None = None) -> dict:
    base = {"source": SOURCE, "source_site": SOURCE_SITE, "terms": GDACS_TERMS, "official_sources": OFFICIAL_SOURCES,
            "current_for_hours": CURRENT_FOR_HOURS, "region": REGION}
    if data is None:
        return {**base, "saved": None, "age_minutes": None, "is_current": False}
    age = age_minutes(data, now)
    return {**base, "saved": data, "age_minutes": age, "is_current": age <= CURRENT_FOR_HOURS * 60}
