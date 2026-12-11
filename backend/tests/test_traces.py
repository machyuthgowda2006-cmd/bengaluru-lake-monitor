"""Ground truth (Milestone B): an analyst traces open water on a lake image; accuracy of rules and U-Net is
then measured against those traces (IoU, precision, recall, F1), never invented."""
from conftest import HDR, login

# truth: water in columns 0-4 of the 10x10 test window. Runs alternate, starting with not-water.
TRUTH = {"lake_id": "testlake", "date": "2021-02-07", "width": 10, "height": 10, "runs": [0] + [5, 5] * 10}


def test_no_traces_means_no_accuracy_numbers(client):
    a = client.get("/api/accuracy").json()
    assert a["traces"] == 0 and a["methods"] == {}


def test_only_analysts_can_trace(client, users):
    assert client.post("/api/traces", json=TRUTH, headers=HDR).status_code == 401
    assert login(client, "viewer").post("/api/traces", json=TRUTH, headers=HDR).status_code == 403


def test_trace_is_checked_against_the_image(client, users):
    analyst = login(client, "analyst")
    bad = [
        {**TRUTH, "width": 11},                         # wrong size for this image
        {**TRUTH, "runs": [0, 5, 5]},                   # does not cover the image
        {**TRUTH, "runs": [-1] + TRUTH["runs"][1:]},    # negative run
        {**TRUTH, "date": "2019-01-01"},                # no such scene image
        {**TRUTH, "lake_id": "../etc"},                 # not a lake id
    ]
    for body in bad:
        r = analyst.post("/api/traces", json=body, headers=HDR)
        assert r.status_code in (404, 422), (body, r.status_code)


def test_trace_then_accuracy_is_computed_from_pixels(client, users):
    analyst = login(client, "analyst")
    r = analyst.post("/api/traces", json=TRUTH, headers=HDR)
    assert r.status_code == 201, r.text
    assert r.json()["water_px"] == 50
    got = client.get("/api/traces/testlake/2021-02-07").json()
    assert got["runs"] == TRUTH["runs"] and got["traced_by"] == "test-analyst"

    a = client.get("/api/accuracy").json()
    assert a["traces"] == 1 and a["pixels"] == 99            # the cloud pixel is not scored
    unet, rules = a["methods"]["unet_v2"], a["methods"]["rules_v1"]
    assert (unet["tp"], unet["fp"], unet["fn"]) == (50, 0, 0) and unet["iou"] == 1.0
    assert (rules["tp"], rules["fp"], rules["fn"]) == (50, 20, 0)
    assert rules["iou"] == round(50 / 70, 3) and rules["precision"] == round(50 / 70, 3)
    assert rules["recall"] == 1.0 and rules["f1"] == round(100 / 120, 3)
    assert a["per_trace"][0]["lake_id"] == "testlake"

    log = login(client, "admin").get("/api/audit").json()
    assert any(e["action"] == "trace" for e in log)
    assert analyst.delete("/api/traces/testlake/2021-02-07", headers=HDR).status_code == 200
    assert client.get("/api/accuracy").json()["traces"] == 0
