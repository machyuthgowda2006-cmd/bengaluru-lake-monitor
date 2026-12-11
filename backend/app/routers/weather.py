"""Rain forecasts per lake (add-on B1). Reading never touches the internet; only an analyst's refresh does."""
import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from .. import weather
from ..accounts import audit, require_app_header, require_role, state_conn
from ..db import read_conn

router = APIRouter(prefix="/weather", tags=["weather"])


@router.get("")
def forecast():
    """The saved forecast with its age. `is_current` is false once it is older than a few hours."""
    try:
        return weather.view(weather.read_cache())
    except (ValueError, KeyError) as e:
        raise HTTPException(500, f"The saved forecast file is damaged ({e}). Refresh to replace it.") from None


@router.post("/refresh", dependencies=[Depends(require_app_header)])
def refresh(user: sqlite3.Row = Depends(require_role("analyst")), con: sqlite3.Connection = Depends(read_conn),
            state: sqlite3.Connection = Depends(state_conn)):
    """Fetch a new forecast from Open-Meteo for every lake. A forecast under 10 minutes old is kept as it is."""
    saved = weather.read_cache()
    if saved and weather.age_minutes(saved) < weather.MIN_REFRESH_MINUTES:
        return {**weather.view(saved), "refreshed": False}
    lakes = [{"lake_id": r["lake_id"], "name": r["name"], "lat": r["centroid_lat"], "lon": r["centroid_lon"]}
             for r in con.execute("SELECT lake_id, name, centroid_lat, centroid_lon FROM lakes ORDER BY name")]
    try:
        new = weather.fetch(lakes)
    except weather.ForecastError as e:
        audit(state, "weather_refresh_failed", user, detail=str(e))
        state.commit()  # keep the audit entry: the error response would otherwise roll it back
        raise HTTPException(502, str(e)) from None
    weather.write_cache(new)
    audit(state, "weather_refresh", user, lakes=len(lakes))
    return {**weather.view(new), "refreshed": True}
