"""Telegram alerts: real messages to the owner's own Telegram chat (free Telegram Bot API, no phone number).

Settings (bot token, chat id) are entered with `python -m app.manage telegram-setup`, which asks for the token
without echoing it and saves both to `data/telegram.json` (git-ignored, not served, not in the Docker image).
`LAKES_TELEGRAM_BOT_TOKEN` and `LAKES_TELEGRAM_CHAT_ID` override the file (for a hosted copy).

The token is part of every request URL, so it is kept out of everything this module returns or raises: network
errors are reported by type only, Telegram's own error text is scrubbed, and httpx request logging is silenced.
API: https://core.telegram.org/bots/api (sendMessage, getUpdates, getMe).
"""
from __future__ import annotations

import json
import logging
import os
import time
from pathlib import Path

import httpx

from .config import DATA_DIR

API = "https://api.telegram.org"
CONFIG_PATH = Path(os.environ.get("LAKES_TELEGRAM_CONFIG", DATA_DIR / "telegram.json"))
TIMEOUT_S = 10
MAX_TEXT = 4096          # sendMessage: 1-4096 characters
MIN_GAP_S = 1.5          # Telegram FAQ: avoid more than one message per second in a single chat
TEST_TEXT = "Bengaluru Lakes: test message. Telegram alerts from the lake monitoring app are working."

logging.getLogger("httpx").setLevel(logging.WARNING)  # httpx logs request URLs, which contain the token
_last_send = 0.0


class TelegramError(Exception):
    """A failure whose message is safe to show: it never contains the bot token."""


class NotConfigured(TelegramError):
    pass


class TooSoon(TelegramError):
    pass


def load_settings(path: Path | None = None) -> dict | None:
    token, chat = os.environ.get("LAKES_TELEGRAM_BOT_TOKEN"), os.environ.get("LAKES_TELEGRAM_CHAT_ID")
    if token and chat:
        return {"token": token, "chat_id": int(chat), "chat_name": "set by environment"}
    p = path or CONFIG_PATH
    if not p.exists():
        return None
    try:
        s = json.loads(p.read_text(encoding="utf-8"))
        return {"token": str(s["token"]), "chat_id": int(s["chat_id"]), "chat_name": str(s.get("chat_name", ""))}
    except (ValueError, KeyError, TypeError):
        raise TelegramError(f"{p.name} is damaged. Run the setup again: python -m app.manage telegram-setup") from None


def save_settings(token: str, chat_id: int, chat_name: str, path: Path | None = None) -> Path:
    p = path or CONFIG_PATH
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps({"token": token, "chat_id": chat_id, "chat_name": chat_name}), encoding="utf-8")
    os.replace(tmp, p)
    return p


def status(path: Path | None = None) -> dict:
    """Safe to return to the web app: never includes the token."""
    try:
        s = load_settings(path)
    except TelegramError as e:
        return {"configured": False, "chat_name": None, "problem": str(e)}
    return {"configured": s is not None, "chat_name": s["chat_name"] if s else None, "problem": None}


def _scrub(text: object, token: str) -> str:
    return str(text).replace(token, "[token]") if token else str(text)


def call(token: str, method: str, params: dict | None = None, post=None):
    post = post or httpx.post
    try:
        r = post(f"{API}/bot{token}/{method}", json=params or {}, timeout=TIMEOUT_S)
    except httpx.HTTPError as e:  # its text includes the URL, and so the token: report the type only
        raise TelegramError(f"Could not reach Telegram ({type(e).__name__}). Check the internet connection.") from None
    try:
        body = r.json()
    except ValueError:
        raise TelegramError(f"Telegram answered HTTP {r.status_code} without a readable reply.") from None
    if not body.get("ok"):
        hint = " The bot token is wrong or was revoked." if body.get("error_code") == 401 else ""
        raise TelegramError(f"Telegram refused: {_scrub(body.get('description'), token)} "
                            f"(code {body.get('error_code')}).{hint}")
    return body["result"]


def compose(text: str) -> str:
    return text[:MAX_TEXT]


def send(text: str, settings: dict | None = None, post=None, clock=time.monotonic) -> int:
    """Sends one message to the configured chat; returns Telegram's message_id."""
    global _last_send
    s = settings or load_settings()
    if s is None:
        raise NotConfigured("Telegram is not set up. Run: python -m app.manage telegram-setup")
    wait = MIN_GAP_S - (clock() - _last_send)
    if wait > 0:
        raise TooSoon(f"Wait {wait:.1f} s: Telegram allows about one message per second.")
    _last_send = clock()
    result = call(s["token"], "sendMessage", {"chat_id": s["chat_id"], "text": compose(text)}, post=post)
    return int(result["message_id"])


def private_chats(token: str, offset: int | None = None, timeout: int = 0, post=None) -> tuple[list[dict], int | None]:
    """People who messaged the bot privately: [{chat_id, name}], plus the offset to ask from next time."""
    params = {"timeout": timeout, "allowed_updates": ["message"]}
    if offset is not None:
        params["offset"] = offset
    updates = call(token, "getUpdates", params, post=post)
    chats, nxt = {}, offset
    for u in updates:
        nxt = u["update_id"] + 1
        m = u.get("message") or {}
        chat, who = m.get("chat") or {}, m.get("from") or {}
        if chat.get("type") == "private":
            name = " ".join(x for x in (who.get("first_name"), who.get("last_name")) if x) or "unknown"
            if who.get("username"):
                name += f" (@{who['username']})"
            chats[chat["id"]] = {"chat_id": chat["id"], "name": name}
    return list(chats.values()), nxt
