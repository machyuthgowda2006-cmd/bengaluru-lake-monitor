"""Build the LARGE real dataset for model training (version 2 of Lake Watch).

    python real_data/fetch_dataset.py                 # 2017-2025, 2 clearest dry-season scenes per year
    python real_data/fetch_dataset.py --per-year 3

Study area: ~28 km x 22 km of east/central Bengaluru (2,600 x 2,000 pixels at 10 m = 5.2 million
pixels per scene) holding all the lakes. For every chosen scene we store 6 bands + the SCL cloud
mask in data/big/<scene>.npz. We also download the ESA WorldCover 2020 and 2021 land-cover maps
(10 m, independent of our own rules) for the same grid; they are our reference labels.

Only the study-area window is read from each Cloud-Optimised GeoTIFF (HTTP range requests).
Existing files are skipped, so a broken run resumes.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from fetch_sentinel2 import (CLOUDY_SCL, GDAL_ENV, STAC_URL, COLLECTION, to_reflectance,  # noqa: E402
                             with_retry)

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "big"
AOI_LL = (77.54, 12.88, 77.80, 13.08)          # lon_min, lat_min, lon_max, lat_max
BANDS = {"blue": "blue", "green": "green", "red": "red", "nir": "nir", "swir1": "swir16", "swir2": "swir22"}
WC_URL = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/{v}/{y}/map/ESA_WorldCover_10m_{y}_{v2}_N12E075_Map.tif"
WC = {2020: ("v100", "v100"), 2021: ("v200", "v200")}


def aoi_bounds(crs):
    from rasterio.warp import transform_bounds
    x0, y0, x1, y1 = transform_bounds("EPSG:4326", crs, *AOI_LL)
    return (np.floor(x0 / 10) * 10, np.floor(y0 / 10) * 10, np.ceil(x1 / 10) * 10, np.ceil(y1 / 10) * 10)


def read(href, bounds, log=None):
    from rasterio.enums import Resampling
    from rasterio.windows import from_bounds
    import rasterio
    x0, y0, x1, y1 = bounds
    shape = (int(round((y1 - y0) / 10)), int(round((x1 - x0) / 10)))

    def _go():
        with rasterio.Env(**GDAL_ENV), rasterio.open(href) as src:
            arr = src.read(1, window=from_bounds(x0, y0, x1, y1, src.transform), out_shape=shape,
                           boundless=True, fill_value=0, resampling=Resampling.nearest)
            if log is not None:
                log["full"] += src.width * src.height * np.dtype(src.dtypes[0]).itemsize
                log["win"] += arr.nbytes
            return arr
    return with_retry(_go)


def worldcover(year, crs, bounds):
    """ESA WorldCover (EPSG:4326, 10 m) reprojected onto the scene's UTM 10 m grid."""
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.transform import from_origin
    from rasterio.vrt import WarpedVRT
    v, v2 = WC[year]
    url = WC_URL.format(v=v, y=year, v2=v2)
    x0, y0, x1, y1 = bounds
    w, h = int(round((x1 - x0) / 10)), int(round((y1 - y0) / 10))

    def _go():
        with rasterio.Env(**GDAL_ENV), rasterio.open(url) as src:
            with WarpedVRT(src, crs=crs, transform=from_origin(x0, y1, 10, 10), width=w, height=h,
                           resampling=Resampling.nearest) as vrt:
                return vrt.read(1)
    return with_retry(_go)


def pick_scenes(client, per_year, years):
    from shapely.geometry import box, shape
    aoi = box(*AOI_LL)
    chosen = []
    for y in years:
        items = client.search(collections=[COLLECTION], bbox=list(AOI_LL), datetime=f"{y}-01-01/{y}-04-30",
                              query={"eo:cloud_cover": {"lt": 25}}).item_collection()
        best = {}
        for it in items:
            if not shape(it.geometry).contains(aoi):
                continue
            k = it.id.rsplit("_", 2)[0]
            if k not in best or it.id > best[k].id:
                best[k] = it
        cands = sorted(best.values(), key=lambda i: i.properties.get("eo:cloud_cover", 100))[:8]
        got = []
        for it in cands:                                  # check cloud over OUR area via SCL (20 m, cheap)
            crs = f"EPSG:{it.properties['proj:epsg']}" if "proj:epsg" in it.properties else it.properties["proj:code"]
            scl = read(it.assets["scl"].href, aoi_bounds(crs))
            cl = float(np.isin(scl, CLOUDY_SCL).mean())
            if cl <= 0.02:
                got.append((cl, it))
        got.sort(key=lambda t: abs(t[1].datetime.timetuple().tm_yday - 46))     # nearest mid-February
        chosen += [it for _, it in got[:per_year]]
        print(f"{y}: {len(got)} clear scenes over the study area -> using {[i.id for _, i in got[:per_year]]}")
    return chosen


def fetch_scene(it, log):
    dest = OUT / f"{it.id}.npz"
    if dest.exists():
        return f"{it.id}: already downloaded"
    crs = f"EPSG:{it.properties['proj:epsg']}" if "proj:epsg" in it.properties else it.properties["proj:code"]
    b = aoi_bounds(crs)
    scl = read(it.assets["scl"].href, b, log)
    dns = np.stack([read(it.assets[a].href, b, log) for a in BANDS.values()])
    refl, off = to_reflectance(dns, it)
    refl = np.nan_to_num(refl, nan=0.0).astype(np.float16)
    np.savez_compressed(dest, bands=refl, scl=scl, bounds=np.array(b), crs=crs, scene=it.id,
                        date=it.datetime.date().isoformat(), offset_removed=off)
    return f"{it.id}: saved {refl.shape} {dest.stat().st_size / 1e6:.0f} MB"


def main():
    from pystac_client import Client
    ap = argparse.ArgumentParser()
    ap.add_argument("--years", type=int, nargs="+", default=list(range(2017, 2026)))
    ap.add_argument("--per-year", type=int, default=2)
    ap.add_argument("--workers", type=int, default=3)
    a = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    client = with_retry(lambda: Client.open(STAC_URL))
    items = pick_scenes(client, a.per_year, a.years)
    log = {"full": 0, "win": 0}
    t0 = time.time()
    with ThreadPoolExecutor(a.workers) as pool:
        for m in pool.map(lambda it: fetch_scene(it, log), items):
            print("  " + m)
    first = np.load(next(OUT.glob("*.npz")))
    crs, b = str(first["crs"]), tuple(first["bounds"])
    for y in WC:
        d = OUT / f"worldcover_{y}.npy"
        if not d.exists():
            np.save(d, worldcover(y, crs, b).astype(np.uint8))
            print(f"  WorldCover {y} saved")
    prev = json.loads((OUT / "log.json").read_text()) if (OUT / "log.json").exists() else {"full": 0, "win": 0}
    log = {k: log[k] + prev[k] for k in log}
    log["scenes"] = len(list(OUT.glob("S2*.npz")))
    (OUT / "log.json").write_text(json.dumps(log))
    print(f"\n{log['scenes']} scenes. Read {log['win'] / 1e9:.2f} GB instead of {log['full'] / 1e9:.1f} GB "
          f"({100 * (1 - log['win'] / max(log['full'], 1)):.2f}% less) in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
