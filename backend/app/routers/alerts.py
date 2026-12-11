"""Alerts: leads to verify, never proof. Analysts record a review (confirm / dismiss + note) in state.db."""
import json
import sqlite3

from fastapi import APIRouter, Depends, HTTPException, Query

from ..db import REVIEW_JOIN, STATUS, read_conn
from ..schemas import Alert, Method

router = APIRouter(prefix="/alerts", tags=["alerts"])

_SQL = f"""SELECT * FROM (
    SELECT a.alert_id, a.lake_id, a.year, a.date, a.method, a.kind, a.value, a.message, a.evidence_json,
           a.confidence, a.confidence_note, {STATUS} AS status, r.note AS review_note, r.evidence AS review_evidence,
           r.reviewed_by, r.reviewed_at, l.name AS lake_name
    FROM alerts a JOIN lakes l USING (lake_id) {REVIEW_JOIN}) a"""


def _alert(r: sqlite3.Row) -> dict:
    d = dict(r)
    d["evidence"] = json.loads(d.pop("evidence_json"))
    return d


@router.get("", response_model=list[Alert])
def list_alerts(lake_id: str | None = None, method: Method | None = None,
                status: str | None = Query(None, pattern="^(NEEDS_HUMAN_CHECK|CONFIRMED|DISMISSED)$"),
                con: sqlite3.Connection = Depends(read_conn)):
    where, args = [], []
    for col, val in (("a.lake_id", lake_id), ("a.method", method), ("a.status", status)):
        if val is not None:
            where.append(f"{col} = ?")
            args.append(val)
    sql = _SQL + (" WHERE " + " AND ".join(where) if where else "") + " ORDER BY a.year, a.lake_name, a.kind"
    return [_alert(r) for r in con.execute(sql, args)]


@router.get("/{alert_id}", response_model=Alert)
def get_alert(alert_id: int, con: sqlite3.Connection = Depends(read_conn)):
    r = con.execute(_SQL + " WHERE a.alert_id = ?", (alert_id,)).fetchone()
    if r is None:
        raise HTTPException(404, f"Unknown alert {alert_id}")
    return _alert(r)
