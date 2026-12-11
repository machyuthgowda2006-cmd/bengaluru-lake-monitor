"""Accounts: argon2id password hashes, server-side sessions, roles, the audit log and CSRF protection.

State lives in data/state.db (see state_schema.sql), never in the pipeline-built app.db.
"""
import hashlib
import json
import secrets
import sqlite3
import threading
import time
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, HTTPException, Request

from .config import CSRF_HEADER, CSRF_VALUE, SESSION_COOKIE, SESSION_HOURS, STATE_DB_PATH

ROLES = ("viewer", "analyst", "admin")          # each role can do everything the ones before it can
_hasher = PasswordHasher()
_DUMMY_HASH = _hasher.hash("timing-equaliser-not-a-password")
_SCHEMA = Path(__file__).with_name("state_schema.sql")

MAX_FAILURES, LOCK_SECONDS = 5, 15 * 60
_failures: dict[str, list[float]] = {}           # username -> recent failure times (in memory)
_lock = threading.Lock()


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def state_connect() -> sqlite3.Connection:
    """Open (and create if needed) the state database."""
    STATE_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(STATE_DB_PATH, check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    con.executescript(_SCHEMA.read_text())
    return con


def state_conn() -> Iterator[sqlite3.Connection]:
    """FastAPI dependency: a writable state-db connection, committed if the request succeeds."""
    con = state_connect()
    try:
        yield con
        con.commit()
    finally:
        con.close()


def audit(con: sqlite3.Connection, action: str, user: sqlite3.Row | dict | None = None,
          target: str | None = None, **detail) -> None:
    con.execute("INSERT INTO audit (at, user_id, username, action, target, detail) VALUES (?,?,?,?,?,?)",
                (now(), user["user_id"] if user else None, user["username"] if user else None, action, target,
                 json.dumps(detail) if detail else None))


def create_user(username: str, password: str, role: str) -> int:
    """Used by registration and by the admin CLI (python -m app.manage)."""
    if role not in ROLES:
        raise ValueError(f"role must be one of {ROLES}")
    con = state_connect()
    try:
        cur = con.execute("INSERT INTO users (username, password_hash, role, created_at) VALUES (?,?,?,?)",
                          (username, _hasher.hash(password), role, now()))
        con.commit()
        return cur.lastrowid
    finally:
        con.close()


# ---- login throttling -------------------------------------------------------------------------------

def _recent_failures(username: str) -> list[float]:
    cutoff = time.monotonic() - LOCK_SECONDS
    return [t for t in _failures.get(username.lower(), []) if t > cutoff]


def is_locked(username: str) -> bool:
    with _lock:
        return len(_recent_failures(username)) >= MAX_FAILURES


def record_failure(username: str) -> None:
    with _lock:
        _failures[username.lower()] = _recent_failures(username) + [time.monotonic()]


def clear_failures(username: str) -> None:
    with _lock:
        _failures.pop(username.lower(), None)


def verify_login(con: sqlite3.Connection, username: str, password: str) -> sqlite3.Row | None:
    """The user if the password matches an active account. Always runs one argon2 verify, so an unknown
    username takes as long as a wrong password."""
    row = con.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    try:
        _hasher.verify(row["password_hash"] if row else _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return None
    if row is None or not row["active"]:
        return None
    if _hasher.check_needs_rehash(row["password_hash"]):
        con.execute("UPDATE users SET password_hash = ? WHERE user_id = ?", (_hasher.hash(password), row["user_id"]))
    return row


# ---- sessions -----------------------------------------------------------------------------------------

def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_session(con: sqlite3.Connection, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires = datetime.now(UTC) + timedelta(hours=SESSION_HOURS)
    con.execute("INSERT INTO sessions VALUES (?,?,?,?)",
                (_digest(token), user_id, now(), expires.isoformat(timespec="seconds")))
    return token


def end_session(con: sqlite3.Connection, token: str | None) -> None:
    if token:
        con.execute("DELETE FROM sessions WHERE token_hash = ?", (_digest(token),))


def end_all_sessions(con: sqlite3.Connection, user_id: int) -> None:
    con.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))


def session_user(con: sqlite3.Connection, token: str | None) -> sqlite3.Row | None:
    if not token:
        return None
    row = con.execute(
        """SELECT u.* , s.expires_at FROM sessions s JOIN users u USING (user_id)
           WHERE s.token_hash = ? AND u.active = 1""", (_digest(token),)).fetchone()
    if row is None or row["expires_at"] < now():
        return None
    return row


# ---- dependencies --------------------------------------------------------------------------------------

def require_app_header(request: Request) -> None:
    """CSRF guard for every request that changes something."""
    if request.headers.get(CSRF_HEADER) != CSRF_VALUE:
        raise HTTPException(403, "Missing app header.")


def current_user(request: Request, con: sqlite3.Connection = Depends(state_conn)) -> sqlite3.Row:
    user = session_user(con, request.cookies.get(SESSION_COOKIE))
    if user is None:
        raise HTTPException(401, "Not signed in.")
    return user


def require_role(minimum: str):
    """Dependency factory: the signed-in user, if their role is at least `minimum`."""
    def check(user: sqlite3.Row = Depends(current_user)) -> sqlite3.Row:
        if ROLES.index(user["role"]) < ROLES.index(minimum):
            raise HTTPException(403, f"Needs the {minimum} role.")
        return user
    return check


def public_user(row: sqlite3.Row) -> dict:
    return {k: row[k] for k in ("user_id", "username", "role", "active", "created_at")} | {"active": bool(row["active"])}
