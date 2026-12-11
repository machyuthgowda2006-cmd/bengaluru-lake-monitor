"""Uploads (Milestone B): analysts upload lake outlines as GeoJSON. Validated strictly, stored in state.db,
tagged user-supplied and kept apart from the verified dataset."""
import json

from conftest import HDR, login

# a ~4 ha square near Bellandur (inside the study area)
SQUARE = [[77.6600, 12.9300], [77.6618, 12.9300], [77.6618, 12.9318], [77.6600, 12.9318], [77.6600, 12.9300]]


def _fc(coords=SQUARE, kind="Polygon", props=None):
    return {"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": props or {}, "geometry": {"type": kind, "coordinates": [coords]}}]}


def _up(c, body, name="Test pond", filename="pond.geojson"):
    data = body if isinstance(body, bytes) else json.dumps(body).encode()
    return c.post("/api/uploads", data={"name": name}, files={"file": (filename, data, "application/geo+json")},
                  headers=HDR)


def test_only_analysts_can_upload(client, users):
    assert _up(client, _fc()).status_code == 401
    assert _up(login(client, "viewer"), _fc()).status_code == 403


def test_valid_outline_is_stored_as_user_supplied_with_area_and_utm_rings(client, users):
    analyst = login(client, "analyst")
    r = _up(analyst, _fc())
    assert r.status_code == 201, r.text
    u = r.json()
    assert u["source"] == "user-supplied" and u["name"] == "Test pond" and u["uploaded_by"] == "test-analyst"
    assert 3.0 < u["area_ha"] < 4.5
    x, y = u["rings_utm"][0][0]
    assert 700_000 < x < 900_000 and 1_400_000 < y < 1_500_000   # UTM 43N metres
    listed = client.get("/api/uploads").json()
    assert any(x["upload_id"] == u["upload_id"] for x in listed)
    assert all(lk["source"] != "user-supplied" for lk in client.get("/api/lakes").json())  # never mixed in
    log = login(client, "admin").get("/api/audit").json()
    assert any(e["action"] == "upload" and e["target"] == "Test pond" for e in log)


def test_bad_files_are_refused_with_a_reason(client, users):
    analyst = login(client, "analyst")
    far = [[c[0] + 2, c[1]] for c in SQUARE]                                   # 200 km away
    bowtie = [[77.66, 12.93], [77.662, 12.932], [77.662, 12.93], [77.66, 12.932], [77.66, 12.93]]
    huge = [[77.55, 12.85], [77.75, 12.85], [77.75, 13.05], [77.55, 13.05], [77.55, 12.85]]
    cases = [
        (b"not json at all", "pond.geojson"),
        (json.dumps({"type": "Point", "coordinates": [77.66, 12.93]}).encode(), "pond.geojson"),
        (json.dumps(_fc(far)).encode(), "pond.geojson"),
        (json.dumps(_fc(bowtie)).encode(), "pond.geojson"),
        (json.dumps(_fc(huge)).encode(), "pond.geojson"),
        (json.dumps(_fc()).encode(), "pond.exe"),
        (b"{" + b" " * (2 * 1024 * 1024) + b"}", "pond.geojson"),
    ]
    for body, filename in cases:
        r = _up(analyst, body, filename=filename)
        assert r.status_code in (413, 422), (filename, r.status_code, r.text[:200])
        assert isinstance(r.json()["detail"], str) and r.json()["detail"]


def test_uploader_or_admin_can_delete(client, users):
    analyst, admin, viewer = login(client, "analyst"), login(client, "admin"), login(client, "viewer")
    uid = _up(analyst, _fc(), name="Delete me").json()["upload_id"]
    assert viewer.delete(f"/api/uploads/{uid}", headers=HDR).status_code == 403
    assert admin.delete(f"/api/uploads/{uid}", headers=HDR).status_code == 200
    assert all(x["upload_id"] != uid for x in client.get("/api/uploads").json())
