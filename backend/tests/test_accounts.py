"""Accounts, sessions, roles, CSRF header and audit log (Milestone B)."""
from fastapi.testclient import TestClient

from conftest import HDR, login


def test_login_sets_httponly_strict_cookie_and_me_works(client, users):
    c = login(client, "analyst")
    cookie = c.cookies.jar
    assert any(k.name == "lakes_session" for k in cookie)
    raw = c.post("/api/auth/login", json={"username": "test-analyst", "password": users["analyst"]}, headers=HDR)
    header = raw.headers["set-cookie"].lower()
    assert "httponly" in header and "samesite=strict" in header
    me = c.get("/api/auth/me").json()
    assert me["username"] == "test-analyst" and me["role"] == "analyst"
    assert "password" not in str(me).lower()
    assert "secure" not in header  # offline demo on http://localhost: a Secure cookie would never be sent back


def test_remember_decides_whether_the_cookie_outlives_the_browser(client, users):
    body = {"username": "test-viewer", "password": users["viewer"]}
    kept = client.post("/api/auth/login", json=body | {"remember": True}, headers=HDR)
    assert "max-age=28800" in kept.headers["set-cookie"].lower()  # 8 hours
    short = client.post("/api/auth/login", json=body | {"remember": False}, headers=HDR)
    cookie = short.headers["set-cookie"].lower()
    assert "max-age" not in cookie and "expires" not in cookie


def test_cookie_is_secure_when_hosted_over_https(client, users, monkeypatch):
    from app import config
    monkeypatch.setattr(config, "SECURE_COOKIE", True)
    raw = client.post("/api/auth/login", json={"username": "test-analyst", "password": users["analyst"]}, headers=HDR)
    assert raw.status_code == 200
    assert "secure" in raw.headers["set-cookie"].lower()


def test_wrong_password_and_unknown_user_look_the_same(client, users):
    a = client.post("/api/auth/login", json={"username": "test-viewer", "password": "wrong-password"}, headers=HDR)
    b = client.post("/api/auth/login", json={"username": "nobody-here", "password": "wrong-password"}, headers=HDR)
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_changes_need_the_app_header(client, users):
    r = client.post("/api/auth/login", json={"username": "test-viewer", "password": users["viewer"]})
    assert r.status_code == 403


def test_anonymous_me_is_401_and_logout_ends_the_session(client, users):
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/session").json() == {"user": None}
    c = login(client, "viewer")
    assert c.get("/api/auth/session").json()["user"]["role"] == "viewer"
    assert c.post("/api/auth/logout", headers=HDR).status_code == 200
    assert c.get("/api/auth/me").status_code == 401


def test_register_makes_a_viewer_and_rejects_weak_or_taken_names(client, users):
    ok = client.post("/api/auth/register", json={"username": "new.person", "password": "a-long-password"}, headers=HDR)
    assert ok.status_code == 201 and ok.json()["role"] == "viewer"
    assert client.post("/api/auth/register", json={"username": "new.person", "password": "a-long-password"},
                       headers=HDR).status_code == 409
    assert client.post("/api/auth/register", json={"username": "short.pw", "password": "short"},
                       headers=HDR).status_code == 422
    assert client.post("/api/auth/register", json={"username": "bad name!", "password": "a-long-password"},
                       headers=HDR).status_code == 422


def test_only_admin_manages_users_and_reads_the_audit_log(client, users):
    client.post("/api/auth/register", json={"username": "promote.me", "password": "a-long-password"}, headers=HDR)
    client.post("/api/auth/login", json={"username": "promote.me", "password": "wrong-password"}, headers=HDR)
    viewer, admin = login(client, "viewer"), login(client, "admin")
    assert viewer.get("/api/users").status_code == 403
    listed = admin.get("/api/users").json()
    target = next(u for u in listed if u["username"] == "promote.me")
    r = admin.patch(f"/api/users/{target['user_id']}", json={"role": "analyst"}, headers=HDR)
    assert r.status_code == 200 and r.json()["role"] == "analyst"
    log = admin.get("/api/audit").json()
    actions = {e["action"] for e in log}
    assert {"login", "login_failed", "register", "user_update"} <= actions
    assert all("password" not in str(e).lower() for e in log)


def test_admin_cannot_remove_their_own_admin_role(client, users):
    admin = login(client, "admin")
    me = admin.get("/api/auth/me").json()
    r = admin.patch(f"/api/users/{me['user_id']}", json={"role": "viewer"}, headers=HDR)
    assert r.status_code == 400


def test_repeated_failures_lock_the_account_for_a_while(client, users):
    from app.accounts import create_user
    create_user("lock-me", "lock-me-password", "viewer")
    for _ in range(5):
        client.post("/api/auth/login", json={"username": "lock-me", "password": "nope-nope-nope"}, headers=HDR)
    r = client.post("/api/auth/login", json={"username": "lock-me", "password": "lock-me-password"}, headers=HDR)
    assert r.status_code == 429


def test_disabled_user_cannot_sign_in_and_loses_sessions(client, users):
    from app.accounts import create_user
    uid = create_user("leaver", "leaver-password", "viewer")
    c = TestClient(client.app)
    assert c.post("/api/auth/login", json={"username": "leaver", "password": "leaver-password"}, headers=HDR).status_code == 200
    admin = login(client, "admin")
    assert admin.patch(f"/api/users/{uid}", json={"active": False}, headers=HDR).status_code == 200
    assert c.get("/api/auth/me").status_code == 401
    assert c.post("/api/auth/login", json={"username": "leaver", "password": "leaver-password"}, headers=HDR).status_code == 401
