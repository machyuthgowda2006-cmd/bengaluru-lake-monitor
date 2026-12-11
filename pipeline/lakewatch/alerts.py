"""Yearly aggregation and persistence-based alert rules.

Both rule sets are copied from the supplied project so the app reproduces its published alerts:
  v2 (U-Net):  _source/lake-watch/src/lakewatch/v2.py   yearly(), find_alerts()
  v1 (rules):  _source/lake-watch/src/lakewatch/real.py find_alerts()
Thresholds were fixed there before results were looked at; they are not tuned here.
Every alert starts as NEEDS_HUMAN_CHECK: it is a lead to verify, not proof of encroachment.
"""
from __future__ import annotations

import numpy as np

CLASSES = ["water", "vegetation", "built", "dry"]
PERSIST = 2
BASE_YEARS = 3
MIN_WATER_SHARE = 0.15
# v2
V2_WATER_DROP, V2_BUILT_UP, V2_DRY_BED = 0.30, 0.05, 0.25
# v1
V1_WATER_DROP, V1_DRY, V1_WEED = 0.30, 0.10, 0.50


def yearly_v2(rows):
    """Mean of the usable (not cloud-skipped) scenes per lake-year, with max-min spread."""
    groups = {}
    for r in rows:
        if not r["skipped"]:
            groups.setdefault((r["lake"], r["year"]), []).append(r)
    out = []
    for (lake, year), rs in sorted(groups.items()):
        d = {"lake": lake, "year": year, "scenes": len(rs), "mapped_ha": rs[0]["mapped_ha"]}
        for cn in CLASSES:
            v = [r[f"{cn}_ha"] for r in rs]
            d[f"{cn}_ha"] = round(float(np.mean(v)), 2)
            d[f"{cn}_spread"] = round(float(max(v) - min(v)), 2)
        out.append(d)
    return out


def _persisting(hist, tests_for):
    alerts, streak, fired = [], {}, set()
    for h in hist[BASE_YEARS:]:
        for kind, (hit, val, msg, evidence) in tests_for(h).items():
            streak[kind] = streak.get(kind, 0) + 1 if hit else 0
            if streak[kind] >= PERSIST and kind not in fired:
                alerts.append({"lake": h["lake"], "year": h["year"], "date": h.get("date"), "kind": kind,
                               "value": val, "message": msg + f" (held {PERSIST}+ years)",
                               "status": "NEEDS_HUMAN_CHECK", "evidence": evidence})
                fired.add(kind)
    return alerts


def alerts_v2(hist):
    """hist: one lake's yearly v2 rows sorted by year."""
    first = hist[:BASE_YEARS]
    bw = float(np.median([h["water_ha"] for h in first]))
    bb = float(np.median([h["built_ha"] for h in first]))
    m = hist[0]["mapped_ha"]
    lab = f"{first[0]['year']}-{first[-1]['year']} median"

    def tests(h):
        drop = 1 - h["water_ha"] / bw if bw else 0
        ev = {"baseline_years": [x["year"] for x in first], "baseline_water_ha": round(bw, 2),
              "baseline_built_ha": round(bb, 2), "mapped_ha": m, "observed": {k: h[k] for k in
              ("water_ha", "vegetation_ha", "built_ha", "dry_ha", "scenes", "water_spread")}}
        return {
            "OPEN_WATER_DROP": (bw >= MIN_WATER_SHARE * m and drop >= V2_WATER_DROP, round(drop * 100, 1),
                                f"Open water {h['water_ha']:.1f} ha is {drop:.0%} below the {lab} ({bw:.1f} ha)", ev),
            "BUILT_UP_INSIDE": ((h["built_ha"] - bb) / m >= V2_BUILT_UP, round(h["built_ha"] - bb, 1),
                                f"Built-up area inside the outline is {h['built_ha'] - bb:+.1f} ha vs. the {lab}", ev),
            "DRY_BED": (h["dry_ha"] / m >= V2_DRY_BED, round(h["dry_ha"], 1),
                        f"Dry/bare land covers {h['dry_ha'] / m:.0%} of the mapped lake", ev),
        }
    return _persisting(hist, tests)


def alerts_v1(hist):
    """hist: one lake's v1 rows sorted by year (keys water_ha, vegetation_ha, dry_ha, date)."""
    first = hist[:BASE_YEARS]
    bw = float(np.median([h["water_ha"] for h in first]))
    lab = f"{first[0]['year']}–{first[-1]['year']} median"
    test_water = bw >= MIN_WATER_SHARE * hist[0]["mapped_ha"]

    def tests(h):
        m = h["mapped_ha"]
        drop = 1 - h["water_ha"] / bw if test_water else 0
        ev = {"baseline_years": [x["year"] for x in first], "baseline_water_ha": round(bw, 2), "mapped_ha": m,
              "observed": {k: h[k] for k in ("water_ha", "vegetation_ha", "dry_ha", "lake_cloud_pct")}}
        return {
            "OPEN_WATER_DROP": (drop >= V1_WATER_DROP, round(drop * 100, 1),
                                f"Open water {h['water_ha']:.0f} ha is {drop:.0%} below the {lab} ({bw:.0f} ha)", ev),
            "DRY_OR_BUILT_INSIDE": (h["dry_ha"] / m >= V1_DRY, h["dry_ha"],
                                    f"{h['dry_ha']:.0f} ha ({h['dry_ha'] / m:.0%}) of the mapped lake looks dry or "
                                    f"built-up: drained, desilting works or encroachment?", ev),
            "WEED_COVER": (h["vegetation_ha"] / m > V1_WEED, h["vegetation_ha"],
                           f"Vegetation (mostly floating weeds) covers {h['vegetation_ha'] / m:.0%} of the lake", ev),
        }
    return _persisting(hist, tests)


def confidence(alert, lake_mapped_ha, other_method_alerts):
    """Transparent, rule-based confidence label (not a probability).

    low    : lake under 40 ha (mixed edge pixels dominate; supplied v2 doc flags these as weakest)
    high   : the other, independent method raised an alert for the same lake within one year
    medium : otherwise
    """
    if lake_mapped_ha < 40:
        return "low", "Lake is under 40 ha, where 10 m edge pixels make areas less reliable."
    if any(o["lake"] == alert["lake"] and abs(o["year"] - alert["year"]) <= 1 for o in other_method_alerts):
        return "high", "The other method (independent rules or U-Net) also flagged this lake within a year."
    return "medium", "Only one method flagged it; lake is large enough for reliable 10 m areas."
