"""Ground truth: analysts trace open water on a lake image, and the rules (v1 logic) and U-Net class maps of
the same pixels are scored against those traces. With no traces there are no accuracy numbers."""
import json
import re
import sqlite3
from functools import lru_cache
from pathlib import Path

import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from PIL import Image
from pydantic import BaseModel, Field

from ..accounts import audit, now, require_app_header, require_role, state_conn
from ..config import WEB_DATA_DIR
from ..db import read_conn

router = APIRouter(tags=["ground truth"])

WATER, CLOUD = 0, 254          # class codes in the exported PNGs (254 cloud, 255 no data)
MAX_SIDE = 2000
_ID = re.compile(r"^[a-z0-9_-]{1,60}$")
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
METHOD_FILES = {"unet_v2": "{date}_class.png", "rules_v1": "rules/{date}_class.png"}


class Trace(BaseModel):
    lake_id: str = Field(pattern=_ID.pattern)
    date: str = Field(pattern=_DATE.pattern)
    width: int = Field(gt=0, le=MAX_SIDE)
    height: int = Field(gt=0, le=MAX_SIDE)
    runs: list[int] = Field(min_length=1, max_length=MAX_SIDE * MAX_SIDE + 1)


def _class_map(lake_id: str, date: str, method: str) -> np.ndarray:
    path = WEB_DATA_DIR / "lakes" / lake_id / METHOD_FILES[method].format(date=date)
    if not path.is_file():
        raise HTTPException(404, f"No {method} image for {lake_id} on {date}")
    return _load_png(path, path.stat().st_mtime)


@lru_cache(maxsize=64)
def _load_png(path: Path, _mtime: float) -> np.ndarray:
    return np.array(Image.open(path))


def _decode(runs: list[int], width: int, height: int) -> np.ndarray:
    flat = np.repeat(np.arange(len(runs)) % 2, runs).astype(bool)
    return flat.reshape(height, width)


def _scores(tp: int, fp: int, fn: int) -> dict:
    ratio = lambda a, b: round(a / b, 3) if b else None  # noqa: E731
    p, r = ratio(tp, tp + fp), ratio(tp, tp + fn)
    return {"tp": tp, "fp": fp, "fn": fn, "iou": ratio(tp, tp + fp + fn), "precision": p, "recall": r,
            "f1": ratio(2 * tp, 2 * tp + fp + fn)}


@router.post("/traces", status_code=201, dependencies=[Depends(require_app_header)])
def save_trace(body: Trace, user: sqlite3.Row = Depends(require_role("analyst")),
               data: sqlite3.Connection = Depends(read_conn), state: sqlite3.Connection = Depends(state_conn)):
    if data.execute("SELECT 1 FROM lakes WHERE lake_id = ?", (body.lake_id,)).fetchone() is None:
        raise HTTPException(404, f"Unknown lake '{body.lake_id}'")
    h, w = _class_map(body.lake_id, body.date, "unet_v2").shape
    if (body.width, body.height) != (w, h):
        raise HTTPException(422, f"This image is {w} x {h} pixels; the trace is {body.width} x {body.height}.")
    if any(n < 0 for n in body.runs) or sum(body.runs) != w * h:
        raise HTTPException(422, "The trace does not cover the image exactly.")
    water = int(sum(body.runs[1::2]))
    state.execute("""INSERT INTO traces VALUES (?,?,?,?,?,?,?,?) ON CONFLICT (lake_id, date) DO UPDATE SET
                     width = excluded.width, height = excluded.height, runs = excluded.runs,
                     water_px = excluded.water_px, traced_by = excluded.traced_by, traced_at = excluded.traced_at""",
                  (body.lake_id, body.date, w, h, json.dumps(body.runs), water, user["username"], now()))
    audit(state, "trace", user, target=f"{body.lake_id} {body.date}", water_px=water)
    return {"lake_id": body.lake_id, "date": body.date, "water_px": water}


@router.get("/traces")
def list_traces(state: sqlite3.Connection = Depends(state_conn)):
    return [dict(r) for r in state.execute(
        "SELECT lake_id, date, width, height, water_px, traced_by, traced_at FROM traces ORDER BY lake_id, date")]


@router.get("/traces/{lake_id}/{date}")
def get_trace(lake_id: str, date: str, state: sqlite3.Connection = Depends(state_conn)):
    r = state.execute("SELECT * FROM traces WHERE lake_id = ? AND date = ?", (lake_id, date)).fetchone()
    if r is None:
        raise HTTPException(404, "No trace for this image yet")
    return {**dict(r), "runs": json.loads(r["runs"])}


@router.delete("/traces/{lake_id}/{date}", dependencies=[Depends(require_app_header)])
def delete_trace(lake_id: str, date: str, user: sqlite3.Row = Depends(require_role("analyst")),
                 state: sqlite3.Connection = Depends(state_conn)):
    r = state.execute("SELECT traced_by FROM traces WHERE lake_id = ? AND date = ?", (lake_id, date)).fetchone()
    if r is None:
        raise HTTPException(404, "No trace for this image")
    if r["traced_by"] != user["username"] and user["role"] != "admin":
        raise HTTPException(403, "Only the person who traced it or an admin can delete this trace.")
    state.execute("DELETE FROM traces WHERE lake_id = ? AND date = ?", (lake_id, date))
    audit(state, "trace_delete", user, target=f"{lake_id} {date}")
    return {"deleted": f"{lake_id} {date}"}


@router.get("/accuracy")
def accuracy(state: sqlite3.Connection = Depends(state_conn)):
    """Water vs not-water, scored on every traced pixel that is not cloud or no-data. Totals pool the pixels
    of all traces, so a large lake weighs more than a small one."""
    traces = state.execute("SELECT * FROM traces ORDER BY lake_id, date").fetchall()
    totals = {m: [0, 0, 0] for m in METHOD_FILES}
    per_trace, pixels = [], 0
    for t in traces:
        truth = _decode(json.loads(t["runs"]), t["width"], t["height"])
        maps = {m: _class_map(t["lake_id"], t["date"], m) for m in METHOD_FILES}
        valid = np.logical_and.reduce([c < CLOUD for c in maps.values()])
        pixels += int(valid.sum())
        row = {"lake_id": t["lake_id"], "date": t["date"], "traced_by": t["traced_by"], "pixels": int(valid.sum())}
        for m, c in maps.items():
            pred = c == WATER
            counts = [int((pred & truth & valid).sum()), int((pred & ~truth & valid).sum()),
                      int((~pred & truth & valid).sum())]
            totals[m] = [a + b for a, b in zip(totals[m], counts)]
            row[m] = _scores(*counts)
        per_trace.append(row)
    return {"traces": len(traces), "pixels": pixels,
            "methods": {m: _scores(*v) for m, v in totals.items()} if traces else {},
            "per_trace": per_trace,
            "note": "Rules = the v1 rules applied to the same Sentinel-2 scene as U-Net. GBM is not scored: its "
                    "model file is a pickle, which this project does not load."}
