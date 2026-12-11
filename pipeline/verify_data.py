"""Phase 2 check: every number in data/app.db must match the supplied project's published results.

    python pipeline/verify_data.py          # exit code 1 if anything is out of tolerance

Compares
  v1 rules  : recomputed rows and alerts  vs _source/.../outputs/real/real_history.csv, real_alerts.csv
  v2 U-Net  : recomputed scene rows, yearly means and alerts
              vs _source/.../outputs/v2/lake_history_scenes.csv, lake_history_years.csv, alerts_v2.csv
  database  : yearly and alerts tables vs the recomputed values
Writes data/derived/verification.json for the docs.
"""
from __future__ import annotations

import csv
import json
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import build_db  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "_source" / "lake-watch" / "outputs"
TOL_V1 = 0.05     # v1 published to 0.1 ha: identical code must match exactly
TOL_V2 = 0.10     # v2: same model; GPU vs CPU float rounding may flip a few 0.01 ha pixels


def rd(path):
    with open(path, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def compare(label, ours, theirs, key, fields, tol, report):
    o = {key(r): r for r in ours}
    t = {key(r): r for r in theirs}
    worst, bad = 0.0, []
    for k in sorted(set(o) & set(t)):
        for f_ours, f_theirs in fields:
            d = abs(float(o[k][f_ours]) - float(t[k][f_theirs]))
            worst = max(worst, d)
            if d > tol:
                bad.append(f"{k} {f_ours}: ours {o[k][f_ours]} vs supplied {t[k][f_theirs]}")
    res = {"compared": len(set(o) & set(t)), "only_ours": sorted(map(str, set(o) - set(t))),
           "only_supplied": sorted(map(str, set(t) - set(o))), "max_abs_diff": round(worst, 3),
           "out_of_tolerance": bad, "tolerance": tol}
    report[label] = res
    ok = not bad and not res["only_supplied"]
    print(f"[{'OK ' if ok else 'BAD'}] {label}: {res['compared']} compared, max diff {worst:.3f}, "
          f"{len(bad)} out of tolerance, missing {len(res['only_supplied'])}, extra {len(res['only_ours'])}")
    return ok


def main():
    v2, v1 = build_db.load_rows()
    years2, al2, al1 = build_db.compute(v2, v1)
    rep, ok = {}, True

    ok &= compare("v1 rows", v1, rd(SRC / "real/real_history.csv"), lambda r: (r["lake"], int(r["year"])),
                  [("mapped_ha", "mapped_ha"), ("water_ha", "water_ha"), ("vegetation_ha", "weeds_ha"),
                   ("dry_ha", "dry_ha")], TOL_V1, rep)
    ok &= compare("v1 alerts", al1, rd(SRC / "real/real_alerts.csv"), lambda r: (r["lake"], r["date"], r["kind"]),
                  [("value", "value")], TOL_V1, rep)
    ok &= compare("v2 scene rows", v2, rd(SRC / "v2/lake_history_scenes.csv"), lambda r: (r["lake"], r["scene"]),
                  [(f"{c}_ha", f"{c}_ha") for c in ("water", "vegetation", "built", "dry")] + [("mapped_ha", "mapped_ha")],
                  TOL_V2, rep)
    ok &= compare("v2 yearly", years2, rd(SRC / "v2/lake_history_years.csv"), lambda r: (r["lake"], int(r["year"])),
                  [(f"{c}_ha", f"{c}_ha") for c in ("water", "vegetation", "built", "dry")], TOL_V2, rep)
    ok &= compare("v2 alerts", al2, rd(SRC / "v2/alerts_v2.csv"), lambda r: (r["lake"], int(r["year"]), r["kind"]),
                  [("value", "value")], 1.0, rep)   # value is a % or ha derived from yearly means

    con = sqlite3.connect(f"file:{build_db.DB}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    db_years = [dict(r) | {"lake": r["name"]} for r in con.execute(
        "SELECT y.*, l.name FROM yearly y JOIN lakes l USING (lake_id) WHERE method='unet_v2'")]
    ok &= compare("database yearly (v2)", db_years, years2, lambda r: (r["lake"], int(r["year"])),
                  [(f"{c}_ha", f"{c}_ha") for c in ("water", "vegetation", "built", "dry")], 1e-9, rep)
    n_db = con.execute("SELECT count(*) FROM alerts").fetchone()[0]
    rep["database alerts"] = {"rows": n_db, "expected": len(al1) + len(al2)}
    if n_db != len(al1) + len(al2):
        ok = False
        print(f"[BAD] database alerts: {n_db} rows, expected {len(al1) + len(al2)}")
    else:
        print(f"[OK ] database alerts: {n_db} rows")

    out = ROOT / "data" / "derived" / "verification.json"
    out.write_text(json.dumps({"passed": bool(ok), **rep}, indent=1))
    print("PASSED" if ok else "FAILED", f"-> {out}")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
