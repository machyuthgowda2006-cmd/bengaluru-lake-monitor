"""Phase 2: build data/app.db from the exported real data. Run after export_web.py.

    python pipeline/build_db.py

The database is rebuilt from scratch each time (it holds no user data until Phase 3 adds
accounts; from then on this script only replaces the measurement tables).
"""
from __future__ import annotations

import csv
import json
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from lakewatch import alerts as A  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
WEB, DERIVED, SRC = ROOT / "data" / "web", ROOT / "data" / "derived", ROOT / "_source" / "lake-watch"
DB = ROOT / "data" / "app.db"
SCHEMA = ROOT / "backend" / "app" / "schema.sql"


def read_csv(path, ints=(), floats=(), bools=()):
    rows = []
    with open(path, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            for k in ints:
                r[k] = int(r[k])
            for k in floats:
                r[k] = float(r[k])
            for k in bools:
                r[k] = r[k] == "True"
            rows.append(r)
    return rows


def load_rows():
    v2 = read_csv(DERIVED / "v2_scene_rows.csv", ints=["year"], bools=["skipped"],
                  floats=["mapped_ha", "cloud_pct", "water_ha", "vegetation_ha", "built_ha", "dry_ha"])
    v1 = read_csv(DERIVED / "v1_rows.csv", ints=["year"],
                  floats=["mapped_ha", "water_ha", "vegetation_ha", "dry_ha", "lake_cloud_pct"])
    return v2, v1


def compute(v2, v1):
    years2 = A.yearly_v2(v2)
    al2, al1 = [], []
    for lake in sorted({r["lake"] for r in years2}):
        al2 += A.alerts_v2([r for r in years2 if r["lake"] == lake])
    for lake in sorted({r["lake"] for r in v1}):
        al1 += A.alerts_v1(sorted([r for r in v1 if r["lake"] == lake], key=lambda r: r["year"]))
    return years2, al2, al1


def facts():
    """Headline numbers, each read from the supplied file named next to it."""
    rr = json.loads((SRC / "outputs/real/real_results.json").read_text(encoding="utf-8"))["summary"]
    log1 = json.loads((SRC / "data/real/download_log.json").read_text())
    met = json.loads((SRC / "outputs/ml/metrics.json").read_text())
    out = {
        "v1_download": ({"window_bytes": log1["window_bytes"], "full_bytes": log1["full_bytes"],
                         "saving_pct": round(log1["saving_pct"], 2)}, "_source/lake-watch/data/real/download_log.json"),
        "v1_iou_vs_scl": (rr["mean_iou_vs_scl"], "_source/lake-watch/outputs/real/real_results.json"),
        "ml_test_metrics": ({"models": met["models"], "split": met["split"],
                             "majority_class_accuracy": met["majority_class_accuracy"],
                             "water": met["water"], "water_pixels_in_test": met["water_pixels_in_test"],
                             "test_pixels_total": met["test_pixels_total"]}, "_source/lake-watch/outputs/ml/metrics.json"),
    }
    big_log = ROOT / "data" / "big" / "log.json"
    if big_log.exists():
        out["v2_download"] = (json.loads(big_log.read_text()), "data/big/log.json")
    return out


def main():
    v2, v1 = load_rows()
    years2, al2, al1 = compute(v2, v1)
    lakes = json.loads((WEB / "lakes.json").read_text())
    ids = {lk["name"]: lk["id"] for lk in lakes}
    mapped = {lk["name"]: lk["mapped_ha"] for lk in lakes}
    scenes = json.loads((WEB / "scenes.json").read_text())

    DB.unlink(missing_ok=True)
    con = sqlite3.connect(DB)
    con.executescript(SCHEMA.read_text())
    con.executemany("INSERT INTO lakes VALUES (?,?,?,?,?,?,?,?,?)", [
        (lk["id"], lk["name"], lk["mapped_ha"], lk["centroid"][0], lk["centroid"][1], json.dumps(lk["geometry"]),
         json.dumps({"window": lk["window"], "outline_norm": lk["outline_norm"]}), int(lk["has_v1"]),
         "OpenStreetMap (ODbL)") for lk in lakes])
    con.executemany("INSERT INTO scenes VALUES (?,?,?,?,?)",
                    [(s["scene"], s["date"], int(s["date"][:4]), int(s["offset_removed"]), "v2 study area") for s in scenes])
    known = {s["scene"] for s in scenes}
    con.executemany("INSERT OR IGNORE INTO scenes VALUES (?,?,?,?,?)",
                    [(r["scene"], r["date"], r["year"], None, "v1 lake window") for r in v1 if r["scene"] not in known])
    con.executemany("INSERT INTO observations VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", [
        (ids[r["lake"]], r["scene"], r["date"], r["year"], "unet_v2", r["mapped_ha"], r["cloud_pct"], int(r["skipped"]),
         r["water_ha"], r["vegetation_ha"], r["built_ha"], r["dry_ha"]) for r in v2] + [
        (ids[r["lake"]], r["scene"], r["date"], r["year"], "rules_v1", r["mapped_ha"], r["lake_cloud_pct"], 0,
         r["water_ha"], r["vegetation_ha"], None, r["dry_ha"]) for r in v1])
    con.executemany("INSERT INTO yearly VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", [
        (ids[y["lake"]], y["year"], "unet_v2", y["scenes"], y["water_ha"], y["water_spread"], y["vegetation_ha"],
         y["vegetation_spread"], y["built_ha"], y["built_spread"], y["dry_ha"], y["dry_spread"]) for y in years2] + [
        (ids[r["lake"]], r["year"], "rules_v1", 1, r["water_ha"], 0, r["vegetation_ha"], 0, None, None, r["dry_ha"], 0)
        for r in v1])
    for method, mine, other in (("unet_v2", al2, al1), ("rules_v1", al1, al2)):
        for a in mine:
            conf, note = A.confidence(a, mapped[a["lake"]], other)
            con.execute("INSERT INTO alerts (lake_id, year, date, method, kind, value, message, evidence_json, "
                        "confidence, confidence_note) VALUES (?,?,?,?,?,?,?,?,?,?)",
                        (ids[a["lake"]], a["year"], a["date"], method, a["kind"], a["value"], a["message"],
                         json.dumps(a["evidence"]), conf, note))
    con.executemany("INSERT INTO facts VALUES (?,?,?)",
                    [(k, json.dumps(v), src) for k, (v, src) in facts().items()])
    con.commit()
    n = {t: con.execute(f"SELECT count(*) FROM {t}").fetchone()[0]
         for t in ("lakes", "scenes", "observations", "yearly", "alerts", "facts")}
    con.close()
    print(f"Built {DB}: {n}")


if __name__ == "__main__":
    main()
