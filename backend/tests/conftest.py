"""Test fixture: a tiny database built from the real schema.

The rows below are TEST DATA ONLY (made-up lakes 'testlake' and 'tinylake'); they never reach
data/app.db. The env vars are set before the app is imported so config picks them up.
"""
import json
import os
import sqlite3
import tempfile
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="lakes-test-"))
os.environ["LAKES_DB"] = str(_TMP / "test.db")
os.environ["LAKES_WEB_DIR"] = str(_TMP / "web")
os.environ["LAKES_DERIVED_DIR"] = str(_TMP / "derived")
os.environ["LAKES_FRONTEND_DIR"] = str(_TMP / "dist")
os.environ["LAKES_STATE_DB"] = str(_TMP / "state.db")
os.environ["LAKES_TELEGRAM_CONFIG"] = str(_TMP / "telegram.json")  # never the owner's real settings

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

SCHEMA = Path(__file__).resolve().parents[1] / "app" / "schema.sql"


def _build():
    dist = _TMP / "dist"
    (dist / "assets").mkdir(parents=True, exist_ok=True)
    (dist / "index.html").write_text("<!doctype html><title>test app</title>")
    (dist / "assets" / "app-123.js").write_text("console.log('test')")
    (_TMP / "secret.txt").write_text("outside the build folder")
    web = _TMP / "web"
    (web / "lakes" / "testlake").mkdir(parents=True, exist_ok=True)
    (web / "lakes" / "testlake" / "2021-02-07_rgb.jpg").write_bytes(b"\xff\xd8test")
    # 10x10 class maps for tracing tests: U-Net water in columns 0-4, rules water in columns 0-6, one cloud pixel
    import numpy as np
    from PIL import Image
    unet = np.full((10, 10), 3, np.uint8); unet[:, :5] = 0; unet[9, 9] = 254
    rules = np.full((10, 10), 3, np.uint8); rules[:, :7] = 0; rules[9, 9] = 254
    (web / "lakes" / "testlake" / "rules").mkdir(exist_ok=True)
    Image.fromarray(unet, mode="L").save(web / "lakes" / "testlake" / "2021-02-07_class.png")
    Image.fromarray(rules, mode="L").save(web / "lakes" / "testlake" / "rules" / "2021-02-07_class.png")
    con = sqlite3.connect(_TMP / "test.db")
    con.executescript(SCHEMA.read_text())
    win = json.dumps({"window": {"width": 10, "height": 10}, "outline_norm": [[[0, 0], [1, 0], [1, 1], [0, 0]]]})
    geom = json.dumps({"type": "Polygon", "coordinates": [[[77.6, 12.9], [77.7, 12.9], [77.7, 13.0], [77.6, 12.9]]]})
    con.executemany("INSERT INTO lakes VALUES (?,?,?,?,?,?,?,?,?)", [
        ("testlake", "Testlake", 100.0, 12.95, 77.65, geom, win, 1, "test"),
        ("tinylake", "Tinylake", 5.0, 12.90, 77.60, geom, win, 0, "test")])
    con.execute("INSERT INTO scenes VALUES ('S2X_T_20210207', '2021-02-07', 2021, 0, 'v2 study area')")
    con.execute("INSERT INTO observations VALUES ('testlake','S2X_T_20210207','2021-02-07',2021,'unet_v2',"
                "100,0.1,0,10,60,5,25)")
    con.executemany("INSERT INTO yearly VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", [
        ("testlake", 2020, "unet_v2", 2, 50, 1, 45, 1, 3, 0, 2, 0),
        ("testlake", 2021, "unet_v2", 1, 10, 0, 60, 0, 5, 0, 25, 0),
        ("testlake", 2021, "rules_v1", 1, 12, 0, 70, 0, None, None, 18, 0)])
    con.execute("INSERT INTO alerts (lake_id, year, method, kind, value, message, evidence_json, confidence, "
                "confidence_note) VALUES ('testlake', 2021, 'unet_v2', 'OPEN_WATER_DROP', 80, 'test message', "
                "'{\"baseline_water_ha\": 50}', 'high', 'test')")
    con.execute("INSERT INTO alerts (lake_id, year, method, kind, value, message, evidence_json, confidence, "
                "confidence_note) VALUES ('tinylake', 2021, 'rules_v1', 'WEED_COVER', 60, 'test v1', '{}', 'low', 'test')")
    con.execute("INSERT INTO facts VALUES ('v1_iou_vs_scl', '{\"NDWI > 0\": 0.5}', 'test.json')")
    con.commit()
    con.close()


_build()


@pytest.fixture(scope="session")
def client():
    from app.main import app
    return TestClient(app)


# --- accounts (Milestone B). Test users only, created through the same code path as the admin CLI. ---
HDR = {"X-Requested-With": "lakes-app"}
PASSWORDS = {"admin": "admin-pass-123", "analyst": "analyst-pass-123", "viewer": "viewer-pass-123"}


@pytest.fixture(scope="session")
def users(client):
    from app.accounts import create_user
    for role, pw in PASSWORDS.items():
        create_user(f"test-{role}", pw, role)
    return PASSWORDS


def login(client, role):
    """A fresh client signed in as test-<role>."""
    from fastapi.testclient import TestClient
    from app.main import app
    c = TestClient(app)
    r = c.post("/api/auth/login", json={"username": f"test-{role}", "password": PASSWORDS[role]}, headers=HDR)
    assert r.status_code == 200, r.text
    return c
