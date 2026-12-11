"""Telegram alerts (real messages to the owner's Telegram chat). Every route needs an analyst; sending also needs
the app header (CSRF). Nothing here returns the bot token."""
import sqlite3
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import telegram
from ..accounts import audit, now, require_app_header, require_role, state_conn
from ..db import read_conn
from .sms import message_text

router = APIRouter(prefix="/telegram", tags=["telegram"])
analyst = require_role("analyst")


class Send(BaseModel):
    kind: Literal["alert", "rain"]
    ref: str = Field(min_length=1, max_length=60)


@router.get("/status")
def status(_user: sqlite3.Row = Depends(analyst)):
    return telegram.status()


@router.get("/history")
def history(_user: sqlite3.Row = Depends(analyst), state: sqlite3.Connection = Depends(state_conn)):
    return [dict(r) for r in state.execute("SELECT * FROM telegram_messages ORDER BY message_id DESC LIMIT 50")]


def _deliver(kind: str, ref: str, text: str, user: sqlite3.Row, state: sqlite3.Connection) -> dict:
    try:
        tid = telegram.send(text)
    except telegram.NotConfigured as e:
        raise HTTPException(409, str(e)) from None
    except telegram.TooSoon as e:
        raise HTTPException(429, str(e)) from None
    except telegram.TelegramError as e:
        audit(state, "telegram_failed", user, target=f"{kind}:{ref}", reason=str(e))
        state.commit()  # keep the audit entry: the error response would otherwise roll it back
        raise HTTPException(502, str(e)) from None
    cur = state.execute("INSERT INTO telegram_messages (kind, ref, text, telegram_id, sent_by, sent_at) "
                        "VALUES (?,?,?,?,?,?)", (kind, ref, text, tid, user["username"], now()))
    audit(state, "telegram_sent", user, target=f"{kind}:{ref}")
    return dict(state.execute("SELECT * FROM telegram_messages WHERE message_id = ?", (cur.lastrowid,)).fetchone())


@router.get("/preview")
def preview(kind: Literal["alert", "rain"], ref: str, _user: sqlite3.Row = Depends(analyst),
            con: sqlite3.Connection = Depends(read_conn)):
    """The exact text that would be sent. Nothing is sent."""
    return {"kind": kind, "ref": ref, "text": message_text(kind, ref, con, prefix="")}


@router.post("/test", status_code=201, dependencies=[Depends(require_app_header)])
def send_test(user: sqlite3.Row = Depends(analyst), state: sqlite3.Connection = Depends(state_conn)):
    return _deliver("test", "-", telegram.TEST_TEXT, user, state)


@router.post("/send", status_code=201, dependencies=[Depends(require_app_header)])
def send(body: Send, user: sqlite3.Row = Depends(analyst), con: sqlite3.Connection = Depends(read_conn),
         state: sqlite3.Connection = Depends(state_conn)):
    """Sends one alert lead or rain advisory, worded exactly like the SMS preview but without the demo label."""
    return _deliver(body.kind, body.ref, message_text(body.kind, body.ref, con, prefix=""), user, state)
