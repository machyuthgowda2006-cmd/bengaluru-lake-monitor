"""Alert review (Milestone B): analysts confirm or dismiss alerts with a note; the review is kept in
state.db by the alert's natural key, so a pipeline rebuild of app.db does not lose it."""
from conftest import HDR, login


def _unet_alert(client):
    return next(a for a in client.get("/api/alerts").json() if a["method"] == "unet_v2")


def test_viewers_and_visitors_cannot_review(client, users):
    a = _unet_alert(client)
    body = {"status": "DISMISSED", "note": "desilting works"}
    assert client.patch(f"/api/alerts/{a['alert_id']}/review", json=body, headers=HDR).status_code == 401
    assert login(client, "viewer").patch(f"/api/alerts/{a['alert_id']}/review", json=body, headers=HDR).status_code == 403


def test_analyst_review_changes_status_counts_and_is_audited(client, users):
    a = _unet_alert(client)
    before = client.get("/api/overview").json()["alerts_needing_check"]
    analyst = login(client, "analyst")
    r = analyst.patch(f"/api/alerts/{a['alert_id']}/review",
                      json={"status": "DISMISSED", "note": "Desilting by BDA, 2021", "evidence": "BDA order 12/2021"},
                      headers=HDR)
    assert r.status_code == 200, r.text
    got = client.get(f"/api/alerts/{a['alert_id']}").json()
    assert (got["status"], got["review_note"], got["reviewed_by"]) == ("DISMISSED", "Desilting by BDA, 2021", "test-analyst")
    assert got["review_evidence"] == "BDA order 12/2021"
    assert client.get("/api/overview").json()["alerts_needing_check"] == before - 1
    assert [x["alert_id"] for x in client.get("/api/alerts?status=DISMISSED").json()] == [a["alert_id"]]
    lake = next(lk for lk in client.get("/api/lakes").json() if lk["lake_id"] == a["lake_id"])
    assert lake["open_alerts"] == 0
    log = login(client, "admin").get("/api/audit").json()
    assert any(e["action"] == "alert_review" and "DISMISSED" in (e["detail"] or "") for e in log)
    # put it back so other tests see the original state
    analyst.patch(f"/api/alerts/{a['alert_id']}/review", json={"status": "NEEDS_HUMAN_CHECK", "note": "reopened"},
                  headers=HDR)
    assert client.get(f"/api/alerts/{a['alert_id']}").json()["status"] == "NEEDS_HUMAN_CHECK"


def test_review_needs_a_note_and_a_known_status(client, users):
    a = _unet_alert(client)
    analyst = login(client, "analyst")
    assert analyst.patch(f"/api/alerts/{a['alert_id']}/review", json={"status": "CONFIRMED", "note": ""},
                         headers=HDR).status_code == 422
    assert analyst.patch(f"/api/alerts/{a['alert_id']}/review", json={"status": "PROVEN", "note": "ok then"},
                         headers=HDR).status_code == 422
    assert analyst.patch("/api/alerts/99999/review", json={"status": "CONFIRMED", "note": "ok then"},
                         headers=HDR).status_code == 404
