"""Alert review: an analyst confirms or dismisses an alert with a note (and optional evidence), or reopens it.
A review records a person's judgement; it does not change the satellite measurements."""
import sqlite3
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..accounts import audit, now, require_app_header, require_role, state_conn
from ..db import read_conn

router = APIRouter(tags=["alerts"])


class Review(BaseModel):
    status: Literal["NEEDS_HUMAN_CHECK", "CONFIRMED", "DISMISSED"]
    note: str = Field(min_length=3, max_length=1000)
    evidence: str | None = Field(None, max_length=500)


@router.patch("/alerts/{alert_id}/review", dependencies=[Depends(require_app_header)])
def review_alert(alert_id: int, body: Review, user: sqlite3.Row = Depends(require_role("analyst")),
                 data: sqlite3.Connection = Depends(read_conn), state: sqlite3.Connection = Depends(state_conn)):
    a = data.execute("SELECT lake_id, year, method, kind FROM alerts WHERE alert_id = ?", (alert_id,)).fetchone()
    if a is None:
        raise HTTPException(404, f"Unknown alert {alert_id}")
    key = (a["lake_id"], a["year"], a["method"], a["kind"])
    state.execute(
        """INSERT INTO alert_reviews VALUES (?,?,?,?,?,?,?,?,?)
           ON CONFLICT (lake_id, year, method, kind) DO UPDATE SET status = excluded.status, note = excluded.note,
             evidence = excluded.evidence, reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at""",
        (*key, body.status, body.note.strip(), (body.evidence or "").strip() or None, user["username"], now()))
    audit(state, "alert_review", user, target=f"{a['lake_id']} {a['year']} {a['method']} {a['kind']}",
          status=body.status, note=body.note.strip())
    return {"alert_id": alert_id, "status": body.status}
