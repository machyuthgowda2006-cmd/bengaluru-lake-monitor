"""Rules (v1 logic) class maps for every v2 lake-scene, so traced ground truth can score rules and U-Net on
exactly the same pixels. Writes data/web/lakes/<id>/rules/<date>_class.png (codes as export_web: 0 water,
1 vegetation, 3 dry/built, 254 cloud, 255 no data). Offline: reads data/big/*.npz only.

    python pipeline/export_rules_masks.py
"""
from __future__ import annotations

import time

import numpy as np

import export_web as ew
from lakewatch import ml


def main():
    t0 = time.time()
    scenes = ew.load_scenes()
    first = np.load(scenes[0]["path"])
    lakes = ew.lake_windows(scenes[0]["crs"], scenes[0]["bounds"], first["scl"].shape)
    n = 0
    for s in scenes:
        z = np.load(s["path"])
        b, scl = z["bands"].astype(np.float32), z["scl"]
        for lk in lakes.values():
            r0, r1, c0, c1 = lk["slice"]
            sub = b[:, r0:r1, c0:c1]
            cls = ew.v1_classify(sub[[ml.GREEN, ml.RED, ml.NIR, ml.SW1]])
            codes = np.where(np.isin(scl[r0:r1, c0:c1], ew.CLOUDY), ew.CLOUD_CODE, cls).astype(np.uint8)
            codes[(sub == 0).all(0)] = ew.NODATA_CODE
            d = ew.WEB / "lakes" / lk["meta"]["id"] / "rules"
            d.mkdir(parents=True, exist_ok=True)
            ew.save_codes(codes, d / f"{s['date']}_class.png")
            n += 1
    print(f"{n} rules class maps in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
