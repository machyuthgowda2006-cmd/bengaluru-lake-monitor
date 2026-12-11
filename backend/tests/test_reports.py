"""Reports (Milestone B): CSV, GeoJSON and PDF, built only from database values."""
import csv
import io


def test_yearly_csv_has_every_row_and_a_source_line(client):
    r = client.get("/api/reports/yearly.csv?method=unet_v2")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert "attachment" in r.headers["content-disposition"]
    rows = list(csv.reader(io.StringIO(r.text)))
    header = rows[1]
    assert rows[0][0].startswith("# Bengaluru Lake Monitoring")
    assert header[:4] == ["lake_id", "name", "mapped_ha", "year"]
    body = [row for row in rows[2:] if row]
    assert [(row[0], row[3]) for row in body] == [("testlake", "2020"), ("testlake", "2021")]


def test_alerts_csv_includes_review_status_and_neutralises_formulas(client):
    r = client.get("/api/reports/alerts.csv")
    rows = [row for row in csv.reader(io.StringIO(r.text)) if row and not row[0].startswith("#")]
    header, body = rows[0], rows[1:]
    assert "status" in header and "review_note" in header and "message" in header
    assert len(body) == 2
    from app.routers.reports import _cell
    assert _cell("=HYPERLINK(1)") == "'=HYPERLINK(1)" and _cell("-3") == "'-3" and _cell(-3.5) == -3.5


def test_geojson_has_outlines_and_properties(client):
    g = client.get("/api/reports/lakes.geojson").json()
    assert g["type"] == "FeatureCollection" and len(g["features"]) == 2
    f = next(f for f in g["features"] if f["properties"]["lake_id"] == "testlake")
    assert f["geometry"]["type"] == "Polygon"
    assert f["properties"]["name"] == "Testlake" and f["properties"]["source"] == "test"
    assert f["properties"]["latest_water_ha"] == 10


def test_lake_and_city_pdfs_are_real_pdfs(client):
    for path in ("/api/reports/lake/testlake.pdf", "/api/reports/city.pdf"):
        r = client.get(path)
        assert r.status_code == 200, path
        assert r.headers["content-type"] == "application/pdf"
        assert r.content[:5] == b"%PDF-" and len(r.content) > 5000
    assert client.get("/api/reports/lake/nope.pdf").status_code == 404
