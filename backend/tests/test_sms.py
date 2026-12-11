"""SMS Alert Centre, demo mode (B2): fake numbers only, nothing ever sent."""
import re
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from app import sms, weather
from app.accounts import state_connect
from conftest import HDR, login

APP = Path(__file__).resolve().parents[1] / "app"


@pytest.fixture(autouse=True)
def clean(tmp_path, monkeypatch):
    monkeypatch.setattr(weather, "CACHE_PATH", tmp_path / "weather_forecast.json")
    con = state_connect()
    con.executescript("DELETE FROM demo_messages; DELETE FROM demo_contacts;")
    con.commit()
    con.close()


# ---- rules ---------------------------------------------------------------------------------------------------

@pytest.mark.parametrize("raw", ["+91 00000 00003", "+91-00000-00003", "+910000000003", " +91 00000 00003 "])
def test_demo_numbers_are_accepted_and_written_one_way(raw):
    assert sms.demo_number(raw) == "+91 00000 00003"


@pytest.mark.parametrize("raw", ["+91 98765 43210", "9876543210", "+91 00000 00010", "+1 00000 00003", "", "00000 00003"])
def test_anything_that_is_not_a_demo_number_is_refused(raw):
    with pytest.raises(sms.NotAFakeNumber):
        sms.demo_number(raw)


def test_the_database_itself_refuses_a_real_number():
    con = state_connect()
    with pytest.raises(sqlite3.IntegrityError):
        con.execute("INSERT INTO demo_contacts (name, number, added_by, added_at) VALUES ('x', '+91 98765 43210', 't', 't')")
    con.close()


def test_no_sms_code_can_reach_the_network():
    for f in (APP / "sms.py", APP / "routers" / "sms.py"):
        imports = re.findall(r"^\s*(?:from|import)\s+([\w.]+)", f.read_text(encoding="utf-8"), re.M)
        assert not {i.split(".")[0] for i in imports} & {"httpx", "requests", "urllib", "socket", "smtplib", "http"}, f


@pytest.mark.parametrize("text,count,encoding", [("a" * 160, 1, "GSM-7"), ("a" * 161, 2, "GSM-7"), ("a" * 306, 2, "GSM-7"),
                                                 ("a" * 307, 3, "GSM-7"), ("₹" * 70, 1, "UCS-2"), ("₹" * 71, 2, "UCS-2")])
def test_segments(text, count, encoding):
    assert sms.segments(text) == {"chars": len(text), "encoding": encoding, "segments": count}


def test_delivery_is_simulated_from_age():
    t0 = datetime(2026, 12, 11, tzinfo=timezone.utc)
    at = lambda s: t0 + timedelta(seconds=s)  # noqa: E731
    created = t0.isoformat()
    assert [sms.delivery(created, "+91 00000 00003", at(s)) for s in (0, 2, 5)] == ["queued", "sent", "delivered"]
    assert sms.delivery(created, "+91 00000 00000", at(5)) == "failed"


def test_messages_say_demo_and_stay_cautious():
    a = sms.alert_text("Bellandur", 2021, "Open water dropped", "Open water 2.3 ha is 97% below the median")
    r = sms.rain_text("Bellandur", "Sat 12 Dec", "Heavy", 70.2, 80, "11 Dec 20:03 IST")
    assert a.startswith(sms.DEMO_PREFIX) and "not proof" in a
    assert r.startswith(sms.DEMO_PREFIX) and "Not an official warning" in r and "70.2 mm" in r
    assert "flood" not in (a + r).lower()


# ---- API -----------------------------------------------------------------------------------------------------

def _alert_id(client):
    return next(a["alert_id"] for a in client.get("/api/alerts").json() if a["method"] == "unet_v2")


def test_reading_is_open_and_changes_need_an_analyst(client, users):
    assert client.get("/api/sms/contacts").json() == [] and client.get("/api/sms/history").json() == []
    body = {"name": "Ward desk", "number": "+91 00000 00001"}
    assert client.post("/api/sms/contacts", json=body, headers=HDR).status_code == 401
    assert login(client, "viewer").post("/api/sms/contacts", json=body, headers=HDR).status_code == 403
    assert login(client, "analyst").post("/api/sms/contacts", json=body).status_code == 403  # no app header
    assert login(client, "analyst").delete("/api/sms/history", headers=HDR).status_code == 200
    assert login(client, "viewer").delete("/api/sms/history", headers=HDR).status_code == 403


def test_a_real_number_is_refused_and_never_stored(client, users):
    analyst = login(client, "analyst")
    r = analyst.post("/api/sms/contacts", json={"name": "Someone", "number": "+91 98765 43210"}, headers=HDR)
    assert r.status_code == 422 and "never stored" in r.json()["detail"]
    assert client.get("/api/sms/contacts").json() == []
    assert "98765" not in str(login(client, "admin").get("/api/audit?limit=20").json())


def test_contacts_are_unique_and_capped(client, users):
    analyst = login(client, "analyst")
    for d in range(10):
        assert analyst.post("/api/sms/contacts", json={"name": f"Desk {d}", "number": f"+91 00000 0000{d}"},
                            headers=HDR).status_code == 201
    again = analyst.post("/api/sms/contacts", json={"name": "Again", "number": "+91 00000 00001"}, headers=HDR)
    assert again.status_code == 409
    cid = client.get("/api/sms/contacts").json()[0]["contact_id"]
    assert analyst.delete(f"/api/sms/contacts/{cid}", headers=HDR).json() == {"ok": True}
    assert len(client.get("/api/sms/contacts").json()) == 9


def test_preview_of_an_alert_stores_and_sends_nothing(client):
    r = client.get(f"/api/sms/preview?kind=alert&ref={_alert_id(client)}").json()
    assert r["text"].startswith(sms.DEMO_PREFIX) and r["segments"] >= 1 and r["demo"] is True
    assert client.get("/api/sms/history").json() == []
    assert client.get("/api/sms/preview?kind=alert&ref=999999").status_code == 404


def test_rain_preview_needs_an_advisory_in_the_saved_forecast(client):
    assert client.get("/api/sms/preview?kind=rain&ref=bellandur:2026-12-12").status_code == 404
    weather.write_cache({"fetched_at": "2026-12-11T14:33:00+00:00", "source": "test", "source_url": "test",
                         "licence": "test", "timezone": "Asia/Kolkata",
                         "lakes": [{"lake_id": "bellandur", "name": "Bellandur", "grid_lat": 12.9, "grid_lon": 77.66,
                                    "days": [{"date": "2026-12-12", "rain_mm": 70.2, "chance_pct": 80}]}]})
    text = client.get("/api/sms/preview?kind=rain&ref=bellandur:2026-12-12").json()["text"]
    assert "Heavy rain (70.2 mm) near Bellandur on Sat 12 Dec, chance 80%" in text and "11 Dec 20:03 IST" in text


def test_send_test_records_a_simulated_message_and_clear_removes_it(client, users):
    analyst = login(client, "analyst")
    cid = analyst.post("/api/sms/contacts", json={"name": "Ward desk", "number": "+91 00000 00004"}, headers=HDR).json()["contact_id"]
    m = analyst.post("/api/sms/test", json={"contact_id": cid, "kind": "alert", "ref": str(_alert_id(client))}, headers=HDR)
    assert m.status_code == 201 and m.json()["status"] == "queued" and m.json()["demo"] is True
    assert m.json()["number"] == "+91 00000 00004" and m.json()["text"].startswith(sms.DEMO_PREFIX)
    assert [h["message_id"] for h in client.get("/api/sms/history").json()] == [m.json()["message_id"]]
    actions = [e["action"] for e in login(client, "admin").get("/api/audit?limit=10").json()]
    assert "sms_demo_test" in actions
    assert analyst.delete("/api/sms/history", headers=HDR).json() == {"cleared": 1}
    assert client.get("/api/sms/history").json() == []
    assert analyst.post("/api/sms/test", json={"contact_id": 999, "kind": "alert", "ref": "1"}, headers=HDR).status_code == 404
