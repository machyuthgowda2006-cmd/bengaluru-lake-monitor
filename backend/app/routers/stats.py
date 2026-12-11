"""Overview counts, headline facts (each with its source file) and the city image set."""
import json
import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from ..config import MEDIA_PREFIX, WEB_DATA_DIR
from ..db import REVIEW_JOIN, STATUS, read_conn
from ..schemas import Fact, Overview

router = APIRouter(tags=["stats"])


@router.get("/overview", response_model=Overview)
def overview(con: sqlite3.Connection = Depends(read_conn)):
    one = lambda sql: con.execute(sql).fetchone()[0]  # noqa: E731
    # Headline counts use the U-Net (v2) alerts; v1 rules re-flag the same events, so adding them would double count.
    flagged = [r[0] for r in con.execute(
        "SELECT DISTINCT l.name FROM alerts a JOIN lakes l USING (lake_id) WHERE a.method = 'unet_v2' ORDER BY l.name")]
    all_lakes = [r[0] for r in con.execute("SELECT name FROM lakes ORDER BY name")]
    return {
        "lakes": len(all_lakes),
        "scenes": one("SELECT count(*) FROM scenes WHERE product = 'v2 study area'"),
        "years": [r[0] for r in con.execute("SELECT DISTINCT year FROM yearly ORDER BY year")],
        "observations": one("SELECT count(*) FROM observations"),
        "alerts_total": one("SELECT count(*) FROM alerts WHERE method = 'unet_v2'"),
        "alerts_needing_check": one(f"SELECT count(*) FROM alerts a {REVIEW_JOIN} WHERE a.method = 'unet_v2' AND {STATUS} = 'NEEDS_HUMAN_CHECK'"),
        "alerts_rules_v1": one("SELECT count(*) FROM alerts WHERE method = 'rules_v1'"),
        "lakes_with_alerts": flagged,
        "steady_lakes": [n for n in all_lakes if n not in flagged],
    }


@router.get("/facts", response_model=list[Fact])
def facts(con: sqlite3.Connection = Depends(read_conn)):
    return [{"key": r["key"], "value": json.loads(r["value_json"]), "source_file": r["source_file"]}
            for r in con.execute("SELECT * FROM facts ORDER BY key")]


@router.get("/city")
def city():
    """Study-area bounds and one true-colour + class image per year, as exported by the pipeline."""
    meta = WEB_DATA_DIR / "city" / "meta.json"
    if not meta.exists():
        raise HTTPException(503, "City images not exported yet (pipeline/export_web.py).")
    m = json.loads(meta.read_text())
    for y in m["years"]:
        y["rgb_url"] = f"{MEDIA_PREFIX}/city/{y['year']}_rgb.jpg"
        y["class_url"] = f"{MEDIA_PREFIX}/city/{y['year']}_class.png"
    return m
