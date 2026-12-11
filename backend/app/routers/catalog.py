"""Catalogue views for the analysis pages: every scene used, every lake's yearly figures, and the
pipeline's verification against the supplied results. Read-only, like the rest of the API."""
import json
import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from ..config import DERIVED_DIR, MEDIA_PREFIX, WEB_DATA_DIR
from ..db import read_conn
from ..schemas import LakeYearRow, Method, Scene

router = APIRouter(tags=["catalog"])


def _city_scenes() -> dict[str, int]:
    """scene_id -> year, for the scenes exported as the city-wide image of their year."""
    meta = WEB_DATA_DIR / "city" / "meta.json"
    if not meta.exists():
        return {}
    return {y["scene"]: y["year"] for y in json.loads(meta.read_text())["years"]}


@router.get("/scenes", response_model=list[Scene])
def scenes(con: sqlite3.Connection = Depends(read_conn)):
    city = _city_scenes()
    rows = con.execute(
        """SELECT s.scene_id, s.date, s.year, s.product, s.offset_removed,
                  count(o.lake_id) AS lakes_observed, coalesce(sum(o.skipped), 0) AS lakes_skipped,
                  avg(o.cloud_pct) AS mean_lake_cloud_pct
           FROM scenes s LEFT JOIN observations o USING (scene_id)
           GROUP BY s.scene_id ORDER BY s.date, s.product""")
    out = []
    for r in rows:
        d = dict(r)
        d["offset_removed"] = None if d["offset_removed"] is None else bool(d["offset_removed"])
        year = city.get(d["scene_id"])
        d["city_rgb_url"] = f"{MEDIA_PREFIX}/city/{year}_rgb.jpg" if year else None
        d["city_class_url"] = f"{MEDIA_PREFIX}/city/{year}_class.png" if year else None
        out.append(d)
    return out


@router.get("/yearly", response_model=list[LakeYearRow])
def yearly(year: int | None = None, method: Method = "unet_v2", con: sqlite3.Connection = Depends(read_conn)):
    sql = """SELECT y.*, l.name, l.mapped_ha FROM yearly y JOIN lakes l USING (lake_id)
             WHERE y.method = ?"""
    args: list = [method]
    if year is not None:
        sql += " AND y.year = ?"
        args.append(year)
    return [dict(r) for r in con.execute(sql + " ORDER BY l.name, y.year", args)]


@router.get("/verification")
def verification():
    """Result of pipeline/verify_data.py: our rebuild compared with the supplied CSV results."""
    path = DERIVED_DIR / "verification.json"
    if not path.exists():
        raise HTTPException(503, "Verification not run yet (pipeline/verify_data.py).")
    return json.loads(path.read_text())
