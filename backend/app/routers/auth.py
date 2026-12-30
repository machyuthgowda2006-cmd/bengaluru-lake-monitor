"""Sign-in, sign-up, sign-out, and admin user management with the audit log."""
import sqlite3
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from ..accounts import (
    audit, clear_failures, current_user, end_all_sessions, end_session, is_locked, new_session, now,
    public_user, record_failure, require_app_header, require_role, session_user, state_conn, verify_login,
    _hasher,
)
from .. import config
from ..config import SESSION_COOKIE, SESSION_HOURS

router = APIRouter(tags=["accounts"])
changes = [Depends(require_app_header)]

USERNAME = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9._-]+$")


class Credentials(BaseModel):
    username: str = Field(min_length=1, max_length=40)
    password: str = Field(min_length=1, max_length=200)
    remember: bool = True  # False: the browser drops the cookie when it closes


class Registration(BaseModel):
    username: str = USERNAME
    password: str = Field(min_length=10, max_length=200)


class UserUpdate(BaseModel):
    role: Literal["admin", "analyst", "viewer"] | None = None
    active: bool | None = None


def _set_cookie(response: Response, token: str, remember: bool) -> None:
    # Secure only when hosted over HTTPS (LAKES_SECURE_COOKIE=1); the offline demo is http://localhost.
    response.set_cookie(SESSION_COOKIE, token, max_age=SESSION_HOURS * 3600 if remember else None, httponly=True,
                        samesite="strict", secure=config.SECURE_COOKIE, path="/")


@router.post("/auth/login", dependencies=changes)
def login(body: Credentials, response: Response, con: sqlite3.Connection = Depends(state_conn)):
    if is_locked(body.username):
        audit(con, "login_locked", target=body.username)
        con.commit()  # keep the audit entry: the error response would otherwise roll it back
        raise HTTPException(429, "Too many failed sign-ins. Try again in 15 minutes.")
    user = verify_login(con, body.username, body.password)
    if user is None:
        record_failure(body.username)
        audit(con, "login_failed", target=body.username)
        con.commit()  # keep the audit entry: the error response would otherwise roll it back
        raise HTTPException(401, "Wrong username or password.")
    clear_failures(body.username)
    _set_cookie(response, new_session(con, user["user_id"]), body.remember)
    audit(con, "login", user)
    return public_user(user)


@router.post("/auth/logout", dependencies=changes)
def logout(request: Request, response: Response, con: sqlite3.Connection = Depends(state_conn)):
    token = request.cookies.get(SESSION_COOKIE)
    user = session_user(con, token)
    end_session(con, token)
    if user:
        audit(con, "logout", user)
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


@router.post("/auth/register", status_code=201, dependencies=changes)
def register(body: Registration, con: sqlite3.Connection = Depends(state_conn)):
    """Anyone can sign up as a viewer; an admin decides who becomes analyst or admin."""
    try:
        cur = con.execute("INSERT INTO users (username, password_hash, role, created_at) VALUES (?,?,?,?)",
                          (body.username, _hasher.hash(body.password), "viewer", now()))
    except sqlite3.IntegrityError:
        raise HTTPException(409, "That username is taken.") from None
    row = con.execute("SELECT * FROM users WHERE user_id = ?", (cur.lastrowid,)).fetchone()
    audit(con, "register", row)
    return public_user(row)


@router.get("/auth/session")
def session(request: Request, con: sqlite3.Connection = Depends(state_conn)):
    """Who is signed in, or null. Always 200, so an anonymous page load logs no error."""
    user = session_user(con, request.cookies.get(SESSION_COOKIE))
    return {"user": public_user(user) if user else None}


@router.get("/auth/me")
def me(user: sqlite3.Row = Depends(current_user)):
    return public_user(user)


@router.get("/users")
def users(_: sqlite3.Row = Depends(require_role("admin")), con: sqlite3.Connection = Depends(state_conn)):
    return [public_user(r) for r in con.execute("SELECT * FROM users ORDER BY username")]


@router.patch("/users/{user_id}", dependencies=changes)
def update_user(user_id: int, body: UserUpdate, admin: sqlite3.Row = Depends(require_role("admin")),
                con: sqlite3.Connection = Depends(state_conn)):
    row = con.execute("SELECT * FROM users WHERE user_id = ?", (user_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "Unknown user.")
    if user_id == admin["user_id"] and (body.role not in (None, "admin") or body.active is False):
        raise HTTPException(400, "You cannot remove your own admin access.")
    if body.role is not None:
        con.execute("UPDATE users SET role = ? WHERE user_id = ?", (body.role, user_id))
    if body.active is not None:
        con.execute("UPDATE users SET active = ? WHERE user_id = ?", (int(body.active), user_id))
        if not body.active:
            end_all_sessions(con, user_id)
    audit(con, "user_update", admin, target=row["username"], **body.model_dump(exclude_none=True))
    return public_user(con.execute("SELECT * FROM users WHERE user_id = ?", (user_id,)).fetchone())


@router.get("/audit")
def audit_log(limit: int = 200, _: sqlite3.Row = Depends(require_role("admin")),
              con: sqlite3.Connection = Depends(state_conn)):
    rows = con.execute("SELECT * FROM audit ORDER BY audit_id DESC LIMIT ?", (min(max(limit, 1), 1000),))
    return [dict(r) for r in rows]
