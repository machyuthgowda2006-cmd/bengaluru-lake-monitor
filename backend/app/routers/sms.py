"""SMS Alert Centre, DEMO MODE ONLY (add-on B2): fake contacts, message previews, simulated sending.
No route here sends anything or uses the network. Reading is open; changes need an analyst."""
import sqlite3
from datetime import date as Date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import sms, weather
from ..accounts import audit, now, require_app_header, require_role, state_conn
from ..db import read_conn
from .alerts import get_alert

router = APIRouter(prefix="/sms", tags=["sms (demo)"])
changes = [Depends(require_app_header)]
IST = timezone(timedelta(hours=5, minutes=30))


class Contact(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    number: str = Field(max_length=30)


class Send(BaseModel):
    contact_id: int
    kind: Literal["alert", "rain"]
    ref: str = Field(min_length=1, max_length=60)


def message_text(kind: str, ref: str, con: sqlite3.Connection, prefix: str = sms.DEMO_PREFIX + " ") -> str:
    """The text for an alert lead or a rain advisory; the SMS demo and Telegram alerts share it."""
    if kind == "alert":
        if not ref.isdigit():
            raise HTTPException(422, "An alert reference is the alert's number.")
        a = get_alert(int(ref), con)
        return sms.alert_text(a["lake_name"], a["year"], sms.ALERT_KIND.get(a["kind"], a["kind"]), a["message"], prefix)
    lake_id, _, day = ref.partition(":")
    v = weather.view(weather.read_cache())
    adv = next((x for x in v["advisories"] if x["lake_id"] == lake_id and x["date"] == day), None)
    if adv is None:
        raise HTTPException(404, "There is no heavy-rain advisory for that lake and day in the saved forecast.")
    updated = datetime.fromisoformat(v["forecast"]["fetched_at"]).astimezone(IST).strftime("%d %b %H:%M IST")
    return sms.rain_text(adv["name"], Date.fromisoformat(day).strftime("%a %d %b"), adv["category"],
                         adv["rain_mm"], adv["chance_pct"], updated, prefix)


def _with_status(row: sqlite3.Row) -> dict:
    d = dict(row)
    return {**d, "status": sms.delivery(d["created_at"], d["number"]), **sms.segments(d["text"]), "demo": True}


@router.get("/contacts")
def contacts(state: sqlite3.Connection = Depends(state_conn)):
    return [dict(r) for r in state.execute("SELECT * FROM demo_contacts ORDER BY name")]


@router.post("/contacts", status_code=201, dependencies=changes)
def add_contact(body: Contact, user: sqlite3.Row = Depends(require_role("analyst")),
                state: sqlite3.Connection = Depends(state_conn)):
    try:
        number = sms.demo_number(body.number)
    except sms.NotAFakeNumber as e:
        raise HTTPException(422, str(e)) from None
    if state.execute("SELECT count(*) FROM demo_contacts").fetchone()[0] >= sms.MAX_CONTACTS:
        raise HTTPException(409, f"The demo keeps at most {sms.MAX_CONTACTS} contacts.")
    try:
        cur = state.execute("INSERT INTO demo_contacts (name, number, added_by, added_at) VALUES (?,?,?,?)",
                            (body.name.strip(), number, user["username"], now()))
    except sqlite3.IntegrityError:
        raise HTTPException(409, f"{number} is already a demo contact.") from None
    audit(state, "sms_demo_contact_added", user, target=number)
    return dict(state.execute("SELECT * FROM demo_contacts WHERE contact_id = ?", (cur.lastrowid,)).fetchone())


@router.delete("/contacts/{contact_id}", dependencies=changes)
def remove_contact(contact_id: int, user: sqlite3.Row = Depends(require_role("analyst")),
                   state: sqlite3.Connection = Depends(state_conn)):
    if state.execute("DELETE FROM demo_contacts WHERE contact_id = ?", (contact_id,)).rowcount == 0:
        raise HTTPException(404, "No such demo contact.")
    audit(state, "sms_demo_contact_removed", user, target=str(contact_id))
    return {"ok": True}


@router.get("/preview")
def preview(kind: Literal["alert", "rain"], ref: str, con: sqlite3.Connection = Depends(read_conn)):
    """The message text that would go out, with its length. Nothing is stored or sent."""
    text = message_text(kind, ref, con)
    return {"kind": kind, "ref": ref, "text": text, **sms.segments(text), "demo": True}


@router.post("/test", status_code=201, dependencies=changes)
def send_test(body: Send, user: sqlite3.Row = Depends(require_role("analyst")),
              con: sqlite3.Connection = Depends(read_conn), state: sqlite3.Connection = Depends(state_conn)):
    """Simulated send: the message is stored in the demo history only. No SMS leaves this laptop."""
    contact = state.execute("SELECT * FROM demo_contacts WHERE contact_id = ?", (body.contact_id,)).fetchone()
    if contact is None:
        raise HTTPException(404, "No such demo contact.")
    text = message_text(body.kind, body.ref, con)
    cur = state.execute(
        "INSERT INTO demo_messages (contact_name, number, kind, ref, text, created_by, created_at) VALUES (?,?,?,?,?,?,?)",
        (contact["name"], contact["number"], body.kind, body.ref, text, user["username"], now()))
    audit(state, "sms_demo_test", user, target=contact["number"], kind=body.kind, ref=body.ref)
    return _with_status(state.execute("SELECT * FROM demo_messages WHERE message_id = ?", (cur.lastrowid,)).fetchone())


@router.get("/history")
def history(state: sqlite3.Connection = Depends(state_conn)):
    return [_with_status(r) for r in state.execute("SELECT * FROM demo_messages ORDER BY message_id DESC LIMIT 200")]


@router.delete("/history", dependencies=changes)
def clear_history(user: sqlite3.Row = Depends(require_role("analyst")), state: sqlite3.Connection = Depends(state_conn)):
    n = state.execute("DELETE FROM demo_messages").rowcount
    audit(state, "sms_demo_history_cleared", user, messages=n)
    return {"cleared": n}
