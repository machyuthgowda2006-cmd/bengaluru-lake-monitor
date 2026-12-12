"""Tropical cyclones near India from GDACS. Reading never touches the internet; only an analyst's check does."""
import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from .. import cyclones
from ..accounts import audit, require_app_header, require_role, state_conn
from ..db import read_conn

router = APIRouter(prefix="/cyclones", tags=["cyclones"])


@router.get("")
def saved():
    """The saved storm list with its age. `is_current` is false once it is older than a few hours."""
    try:
        return cyclones.view(cyclones.read_cache())
    except (ValueError, KeyError) as e:
        raise HTTPException(500, f"The saved cyclone file is damaged ({e}). Check again to replace it.") from None


@router.post("/refresh", dependencies=[Depends(require_app_header)])
def refresh(user: sqlite3.Row = Depends(require_role("analyst")), con: sqlite3.Connection = Depends(read_conn),
            state: sqlite3.Connection = Depends(state_conn)):
    """Fetch GDACS's storm list. A list under 10 minutes old is kept as it is."""
    old = cyclones.read_cache()
    if old and cyclones.age_minutes(old) < cyclones.MIN_REFRESH_MINUTES:
        return {**cyclones.view(old), "refreshed": False}
    lon, lat = con.execute("SELECT AVG(centroid_lon), AVG(centroid_lat) FROM lakes").fetchone()
    try:
        new = cyclones.fetch((lon, lat))
    except cyclones.CycloneError as e:
        audit(state, "cyclones_refresh_failed", user, detail=str(e))
        state.commit()  # keep the audit entry: the error response would otherwise roll it back
        raise HTTPException(502, str(e)) from None
    cyclones.write_cache(new)
    audit(state, "cyclones_refresh", user, storms=len(new["storms"]))
    return {**cyclones.view(new), "refreshed": True}
