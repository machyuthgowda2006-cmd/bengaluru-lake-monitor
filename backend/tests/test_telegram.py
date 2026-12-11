"""Telegram alerts. Every test is offline: Telegram is replaced by a fake, and the token must never leak."""
import json

import httpx
import pytest

from app import telegram
from conftest import HDR, login

TOKEN = "123456:SECRET-test-token-abcdef"
CHAT = 424242


@pytest.fixture(autouse=True)
def offline(tmp_path, monkeypatch):
    """Own settings file per test, no rate limit unless a test sets one, and no real network call."""
    monkeypatch.setattr(telegram, "CONFIG_PATH", tmp_path / "telegram.json")
    monkeypatch.setattr(telegram, "MIN_GAP_S", 0)
    monkeypatch.delenv("LAKES_TELEGRAM_BOT_TOKEN", raising=False)
    monkeypatch.delenv("LAKES_TELEGRAM_CHAT_ID", raising=False)

    def no_network(*_a, **_k):
        raise AssertionError("a test tried to reach Telegram")
    monkeypatch.setattr(telegram.httpx, "post", no_network)


@pytest.fixture
def configured():
    telegram.save_settings(TOKEN, CHAT, "Test Owner (@owner)")


def fake_telegram(monkeypatch, body=None, status=200, seen=None):
    def post(url, json=None, timeout=None):
        if seen is not None:
            seen.append({"url": url, "json": json})
        return httpx.Response(status, json=body or {"ok": True, "result": {"message_id": 77}},
                              request=httpx.Request("POST", url))
    monkeypatch.setattr(telegram.httpx, "post", post)


def no_token(*texts):
    for t in texts:
        assert TOKEN not in str(t) and "SECRET" not in str(t)


# ---- module --------------------------------------------------------------------------------------------------

def test_settings_round_trip_and_status_hides_the_token(configured):
    s = telegram.load_settings()
    assert s == {"token": TOKEN, "chat_id": CHAT, "chat_name": "Test Owner (@owner)"}
    st = telegram.status()
    assert st == {"configured": True, "chat_name": "Test Owner (@owner)", "problem": None}
    no_token(st)


def test_damaged_settings_file_is_reported_not_crashed():
    telegram.CONFIG_PATH.write_text("{not json", encoding="utf-8")
    st = telegram.status()
    assert st["configured"] is False and "damaged" in st["problem"]


def test_environment_overrides_the_file(monkeypatch, configured):
    monkeypatch.setenv("LAKES_TELEGRAM_BOT_TOKEN", "999:env-token")
    monkeypatch.setenv("LAKES_TELEGRAM_CHAT_ID", "5")
    assert telegram.load_settings()["chat_id"] == 5


def test_send_posts_plain_text_to_the_chat(monkeypatch, configured):
    seen = []
    fake_telegram(monkeypatch, seen=seen)
    assert telegram.send("hello " * 1000) == 77
    assert seen[0]["url"].endswith("/sendMessage")
    assert seen[0]["json"]["chat_id"] == CHAT
    assert len(seen[0]["json"]["text"]) == telegram.MAX_TEXT  # Telegram's 4096-character limit
    assert "parse_mode" not in seen[0]["json"]


def test_telegram_error_text_is_scrubbed_of_the_token(monkeypatch, configured):
    fake_telegram(monkeypatch, {"ok": False, "error_code": 401, "description": f"Unauthorized {TOKEN}"}, 401)
    with pytest.raises(telegram.TelegramError) as e:
        telegram.send("x")
    no_token(e.value)
    assert "wrong or was revoked" in str(e.value)


def test_network_error_never_shows_the_url(monkeypatch, configured):
    def down(url, **_k):
        raise httpx.ConnectError(f"cannot connect to {url}")
    monkeypatch.setattr(telegram.httpx, "post", down)
    with pytest.raises(telegram.TelegramError) as e:
        telegram.send("x")
    no_token(e.value, e.value.__cause__, e.value.__context__ if e.value.__suppress_context__ is False else "")
    assert "ConnectError" in str(e.value)


def test_messages_are_spaced_out(monkeypatch, configured):
    fake_telegram(monkeypatch)
    monkeypatch.setattr(telegram, "MIN_GAP_S", 1.5)
    monkeypatch.setattr(telegram, "_last_send", 0.0)
    t = iter([10.0, 10.2])
    telegram.send("one", clock=lambda: next(t))
    with pytest.raises(telegram.TooSoon):
        telegram.send("two", clock=lambda: 10.4)


def test_private_chats_are_read_from_updates(monkeypatch):
    updates = [{"update_id": 5, "message": {"chat": {"id": 11, "type": "private"},
                                            "from": {"first_name": "Asha", "username": "asha"}}},
               {"update_id": 6, "message": {"chat": {"id": -3, "type": "group"}, "from": {"first_name": "G"}}}]
    fake_telegram(monkeypatch, {"ok": True, "result": updates})
    chats, nxt = telegram.private_chats(TOKEN)
    assert chats == [{"chat_id": 11, "name": "Asha (@asha)"}] and nxt == 7


# ---- API ---------------------------------------------------------------------------------------------------

def test_routes_need_an_analyst(client, users):
    assert client.get("/api/telegram/status").status_code == 401
    viewer = login(client, "viewer")
    assert viewer.get("/api/telegram/status").status_code == 403
    assert viewer.post("/api/telegram/test", headers=HDR).status_code == 403


def test_sending_needs_the_app_header(client, users, configured):
    assert login(client, "analyst").post("/api/telegram/test").status_code == 403


def test_not_configured_says_how_to_set_up(client, users):
    analyst = login(client, "analyst")
    assert analyst.get("/api/telegram/status").json()["configured"] is False
    r = analyst.post("/api/telegram/test", headers=HDR)
    assert r.status_code == 409 and "telegram-setup" in r.json()["detail"]


def test_send_alert_is_real_wording_without_demo_label_and_is_recorded(client, users, monkeypatch, configured):
    seen = []
    fake_telegram(monkeypatch, seen=seen)
    analyst = login(client, "analyst")
    alert_id = client.get("/api/alerts").json()[0]["alert_id"]
    r = analyst.post("/api/telegram/send", json={"kind": "alert", "ref": str(alert_id)}, headers=HDR)
    assert r.status_code == 201
    text = seen[0]["json"]["text"]
    assert text.startswith("Bengaluru Lakes lead to check:") and "not proof of encroachment" in text
    assert "DEMO" not in text
    hist = analyst.get("/api/telegram/history").json()
    assert hist[0]["kind"] == "alert" and hist[0]["telegram_id"] == 77 and hist[0]["sent_by"] == "test-analyst"
    no_token(r.text, json.dumps(hist), analyst.get("/api/telegram/status").text)


def test_failure_is_502_audited_and_token_free(client, users, monkeypatch, configured):
    fake_telegram(monkeypatch, {"ok": False, "error_code": 401, "description": f"Unauthorized {TOKEN}"}, 401)
    r = login(client, "analyst").post("/api/telegram/test", headers=HDR)
    assert r.status_code == 502
    audit = login(client, "admin").get("/api/audit?limit=10").json()
    assert any(e["action"] == "telegram_failed" for e in audit)
    no_token(r.text, json.dumps(audit))


def test_preview_matches_what_is_sent_and_sends_nothing(client, users, monkeypatch, configured):
    analyst = login(client, "analyst")
    alert_id = client.get("/api/alerts").json()[0]["alert_id"]
    text = analyst.get(f"/api/telegram/preview?kind=alert&ref={alert_id}").json()["text"]
    seen = []
    fake_telegram(monkeypatch, seen=seen)
    analyst.post("/api/telegram/send", json={"kind": "alert", "ref": str(alert_id)}, headers=HDR)
    assert seen[0]["json"]["text"] == text


def test_rain_without_an_advisory_is_404_and_nothing_is_sent(client, users, configured):
    r = login(client, "analyst").post("/api/telegram/send", json={"kind": "rain", "ref": "nolake:2026-12-12"},
                                      headers=HDR)
    assert r.status_code == 404  # the offline fixture would fail the test if anything reached Telegram


def test_too_soon_is_429(client, users, monkeypatch, configured):
    fake_telegram(monkeypatch)
    monkeypatch.setattr(telegram, "MIN_GAP_S", 60)
    monkeypatch.setattr(telegram, "_last_send", 0.0)
    analyst = login(client, "analyst")
    assert analyst.post("/api/telegram/test", headers=HDR).status_code in (201, 429)
    assert analyst.post("/api/telegram/test", headers=HDR).status_code == 429
