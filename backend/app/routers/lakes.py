"""Lakes, their yearly history and their satellite images."""
import json
import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Query

from ..config import MEDIA_PREFIX, WEB_DATA_DIR
from ..db import REVIEW_JOIN, STATUS, read_conn
from ..schemas import LakeDetail, LakeSummary, Method, SceneImage, YearRow

router = APIRouter(prefix="/lakes", tags=["lakes"])

_SUMMARY_SQL = f"""
SELECT l.*,
       (SELECT count(*) FROM alerts a {REVIEW_JOIN} WHERE a.lake_id = l.lake_id AND {STATUS} = 'NEEDS_HUMAN_CHECK') AS open_alerts,
       y.year AS latest_year, y.water_ha AS latest_water_ha
FROM lakes l
LEFT JOIN yearly y ON y.lake_id = l.lake_id AND y.method = 'unet_v2'
     AND y.year = (SELECT max(year) FROM yearly WHERE lake_id = l.lake_id AND method = 'unet_v2')
"""


def _summary(row: sqlite3.Row) -> dict:
    keys = LakeSummary.model_fields
    return {k: (bool(row[k]) if k == "has_v1" else row[k]) for k in keys}


def _lake_or_404(con: sqlite3.Connection, lake_id: str) -> sqlite3.Row:
    row = con.execute(_SUMMARY_SQL + " WHERE l.lake_id = ?", (lake_id,)).fetchone()
    if row is None:
        raise HTTPException(404, f"Unknown lake '{lake_id}'")
    return row


@router.get("", response_model=list[LakeSummary])
def list_lakes(con: sqlite3.Connection = Depends(read_conn)):
    return [_summary(r) for r in con.execute(_SUMMARY_SQL + " ORDER BY l.mapped_ha DESC")]


def _detail(row: sqlite3.Row) -> dict:
    win = json.loads(row["window_json"])
    return {**_summary(row), "geometry": json.loads(row["geometry"]),
            "window": win["window"], "outline_norm": win["outline_norm"]}


@router.get("/details", response_model=list[LakeDetail])
def list_lake_details(con: sqlite3.Connection = Depends(read_conn)):
    """All lakes with outlines in one call (the 3D map draws every lake at once)."""
    return [_detail(r) for r in con.execute(_SUMMARY_SQL + " ORDER BY l.mapped_ha DESC")]


@router.get("/{lake_id}", response_model=LakeDetail)
def get_lake(lake_id: str, con: sqlite3.Connection = Depends(read_conn)):
    return _detail(_lake_or_404(con, lake_id))


@router.get("/{lake_id}/history", response_model=list[YearRow])
def history(lake_id: str, method: Method | None = Query(None), con: sqlite3.Connection = Depends(read_conn)):
    _lake_or_404(con, lake_id)
    sql, args = "SELECT * FROM yearly WHERE lake_id = ?", [lake_id]
    if method:
        sql, args = sql + " AND method = ?", args + [method]
    return [dict(r) for r in con.execute(sql + " ORDER BY method, year", args)]


def _media(rel: str) -> str | None:
    """URL for a file under data/web, or None if it was not exported (never a broken link)."""
    return f"{MEDIA_PREFIX}/{rel}" if (WEB_DATA_DIR / rel).exists() else None


@router.get("/{lake_id}/images", response_model=list[SceneImage])
def images(lake_id: str, method: Method | None = Query(None), con: sqlite3.Connection = Depends(read_conn)):
    _lake_or_404(con, lake_id)
    sql, args = "SELECT * FROM observations WHERE lake_id = ?", [lake_id]
    if method:
        sql, args = sql + " AND method = ?", args + [method]
    out = []
    for r in con.execute(sql + " ORDER BY method, date", args):
        base = f"lakes/{lake_id}/" + (f"{r['date']}" if r["method"] == "unet_v2" else f"v1/{r['year']}")
        out.append({"date": r["date"], "year": r["year"], "method": r["method"], "scene_id": r["scene_id"],
                    "cloud_pct": r["cloud_pct"], "skipped": bool(r["skipped"]),
                    "rgb_url": _media(base + "_rgb.jpg"), "class_url": _media(base + "_class.png")})
    return out
