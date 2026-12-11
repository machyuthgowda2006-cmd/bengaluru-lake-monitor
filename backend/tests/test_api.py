def test_health_reports_data_ready(client):
    body = client.get("/api/health").json()
    assert body == {"status": "ok", "database_ready": True, "web_data_ready": False}


def test_lakes_sorted_by_area_with_latest_v2_water_and_open_alerts(client):
    lakes = client.get("/api/lakes").json()
    assert [lk["lake_id"] for lk in lakes] == ["testlake", "tinylake"]
    t = lakes[0]
    assert lakes[1]["open_alerts"] == 1   # open_alerts counts both methods for the lake itself
    assert (t["latest_year"], t["latest_water_ha"], t["open_alerts"], t["has_v1"]) == (2021, 10, 1, True)
    assert lakes[1]["latest_year"] is None


def test_lake_detail_and_404(client):
    d = client.get("/api/lakes/testlake").json()
    assert d["geometry"]["type"] == "Polygon" and d["window"]["width"] == 10
    assert client.get("/api/lakes/nope").status_code == 404


def test_history_filters_by_method(client):
    assert len(client.get("/api/lakes/testlake/history").json()) == 3
    v1 = client.get("/api/lakes/testlake/history", params={"method": "rules_v1"}).json()
    assert [(r["year"], r["built_ha"]) for r in v1] == [(2021, None)]
    assert client.get("/api/lakes/testlake/history", params={"method": "magic"}).status_code == 422


def test_images_only_link_files_that_exist(client):
    (img,) = client.get("/api/lakes/testlake/images").json()
    assert img["rgb_url"] == "/media/lakes/testlake/2021-02-07_rgb.jpg"
    assert img["class_url"] == "/media/lakes/testlake/2021-02-07_class.png"
    assert client.get(img["rgb_url"]).status_code == 200
    import shutil
    from app.config import WEB_DATA_DIR
    png = WEB_DATA_DIR / "lakes" / "testlake" / "2021-02-07_class.png"
    shutil.move(png, png.with_suffix(".bak"))
    try:
        assert client.get("/api/lakes/testlake/images").json()[0]["class_url"] is None   # missing file: no link
    finally:
        shutil.move(png.with_suffix(".bak"), png)


def test_alerts_list_filter_and_detail(client):
    (a,) = client.get("/api/alerts", params={"method": "unet_v2"}).json()
    assert a["status"] == "NEEDS_HUMAN_CHECK" and a["evidence"]["baseline_water_ha"] == 50
    assert a["lake_name"] == "Testlake"
    assert client.get("/api/alerts", params={"lake_id": "tinylake", "method": "unet_v2"}).json() == []
    assert client.get("/api/alerts", params={"status": "bogus"}).status_code == 422
    assert client.get(f"/api/alerts/{a['alert_id']}").json()["kind"] == "OPEN_WATER_DROP"
    assert client.get("/api/alerts/999").status_code == 404


def test_overview_and_facts(client):
    o = client.get("/api/overview").json()
    assert o["lakes"] == 2 and o["alerts_needing_check"] == 1 and o["alerts_rules_v1"] == 1
    assert o["lakes_with_alerts"] == ["Testlake"] and o["steady_lakes"] == ["Tinylake"]
    (f,) = client.get("/api/facts").json()
    assert f["source_file"] == "test.json"


def test_city_503_until_exported(client):
    assert client.get("/api/city").status_code == 503


def test_api_is_read_only(client):
    assert client.post("/api/lakes").status_code == 405


def test_details_returns_every_lake_with_outline(client):
    rows = client.get("/api/lakes/details").json()
    assert [r["lake_id"] for r in rows] == ["testlake", "tinylake"]
    assert rows[0]["outline_norm"][0][0] == [0, 0]


def test_scenes_count_lake_observations(client):
    (s,) = client.get("/api/scenes").json()
    assert s["scene_id"] == "S2X_T_20210207" and s["product"] == "v2 study area"
    assert s["lakes_observed"] >= 1 and s["lakes_skipped"] == 0
    assert s["city_rgb_url"] is None  # no city export in the fixture


def test_yearly_filters_and_joins_lake_names(client):
    rows = client.get("/api/yearly").json()
    assert [(r["name"], r["year"]) for r in rows] == [("Testlake", 2020), ("Testlake", 2021)]
    assert rows[0]["mapped_ha"] > 0
    assert [r["year"] for r in client.get("/api/yearly", params={"year": 2021}).json()] == [2021]
    assert len(client.get("/api/yearly", params={"method": "rules_v1"}).json()) == 1


def test_verification_missing_is_503(client):
    assert client.get("/api/verification").status_code == 503


def test_built_app_is_served_at_root_and_for_page_links(client):
    for path in ("/", "/lakes", "/alerts?x=1", "/map"):
        r = client.get(path)
        assert r.status_code == 200 and "test app" in r.text, path
        assert r.headers["content-type"].startswith("text/html")
    js = client.get("/assets/app-123.js")
    assert js.status_code == 200 and "console.log" in js.text


def test_app_page_is_never_cached_but_hashed_assets_are(client):
    # a rebuilt app must show at once: the page is revalidated, its content-hashed files can be kept
    for path in ("/", "/map", "/index.html"):
        assert client.get(path).headers["cache-control"] == "no-cache", path
    assert "immutable" in client.get("/assets/app-123.js").headers["cache-control"]


def test_built_app_does_not_hide_api_errors_or_docs(client):
    r = client.get("/api/does-not-exist")
    assert r.status_code == 404 and r.headers["content-type"].startswith("application/json")
    assert client.get("/docs").status_code == 200
    assert client.get("/assets/missing.js").status_code == 404   # a missing file is not the page


def test_built_app_refuses_paths_outside_the_build(client):
    for path in ("/..%2fsecret.txt", "/%2e%2e/secret.txt", "/assets/..%2f..%2fsecret.txt"):
        r = client.get(path)
        assert "outside the build folder" not in r.text, path
