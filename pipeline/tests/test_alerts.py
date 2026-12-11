import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lakewatch import alerts as A  # noqa: E402
import export_web as E  # noqa: E402


def v2_year(year, water, dry=0.0, built=0.0, mapped=100.0):
    return {"lake": "L", "year": year, "mapped_ha": mapped, "scenes": 2, "water_ha": water,
            "vegetation_ha": mapped - water - dry - built, "built_ha": built, "dry_ha": dry, "water_spread": 0}


def test_water_drop_needs_two_years_in_a_row():
    one_bad_year = [v2_year(y, 50) for y in (2017, 2018, 2019)] + [v2_year(2020, 10), v2_year(2021, 50)]
    assert A.alerts_v2(one_bad_year) == []
    two_bad_years = one_bad_year[:4] + [v2_year(2021, 10)]
    al = A.alerts_v2(two_bad_years)
    assert [(a["kind"], a["year"], a["status"]) for a in al] == [("OPEN_WATER_DROP", 2021, "NEEDS_HUMAN_CHECK")]
    assert al[0]["evidence"]["baseline_water_ha"] == 50


def test_dry_bed_alert_fires_once():
    hist = [v2_year(y, 50) for y in (2017, 2018, 2019)] + [v2_year(y, 50, dry=30) for y in (2020, 2021, 2022)]
    kinds = [a["kind"] for a in A.alerts_v2(hist)]
    assert kinds == ["DRY_BED"]


def test_yearly_skips_cloudy_scenes_and_reports_spread():
    rows = [{"lake": "L", "year": 2020, "mapped_ha": 10, "skipped": False, "water_ha": 4, "vegetation_ha": 6,
             "built_ha": 0, "dry_ha": 0},
            {"lake": "L", "year": 2020, "mapped_ha": 10, "skipped": False, "water_ha": 6, "vegetation_ha": 4,
             "built_ha": 0, "dry_ha": 0},
            {"lake": "L", "year": 2020, "mapped_ha": 10, "skipped": True, "water_ha": 0, "vegetation_ha": 0,
             "built_ha": 0, "dry_ha": 10}]
    (y,) = A.yearly_v2(rows)
    assert (y["scenes"], y["water_ha"], y["water_spread"], y["dry_ha"]) == (2, 5.0, 2.0, 0.0)


def test_confidence_rule():
    a = {"lake": "L", "year": 2021}
    assert A.confidence(a, 30, [])[0] == "low"
    assert A.confidence(a, 100, [{"lake": "L", "year": 2022}])[0] == "high"
    assert A.confidence(a, 100, [{"lake": "M", "year": 2021}])[0] == "medium"


def test_v1_rules_map_to_shared_codes():
    # green, red, nir, swir for: clear water, dense vegetation, bare soil
    g = np.array([[0.08, 0.05, 0.15]]); r = np.array([[0.05, 0.03, 0.20]])
    n = np.array([[0.03, 0.40, 0.25]]); s = np.array([[0.02, 0.20, 0.30]])
    big = [np.repeat(np.repeat(b, 3, 0), 3, 1) for b in (g, r, n, s)]   # 3x3 blocks survive the median filter
    codes = E.v1_classify(np.stack(big))
    assert codes[1, 1] == 0 and codes[1, 4] == 1 and codes[1, 7] == 3
