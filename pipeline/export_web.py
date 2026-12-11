"""Phase 2: turn the real Sentinel-2 data into files the web app can load.

    python pipeline/export_web.py            # needs data/big/ (pipeline/fetch_dataset.py)

Inputs (all real, nothing invented):
  data/big/S2*.npz                          v2 study-area scenes (6 bands + SCL)
  pipeline/inputs/lakes_osm_v2.geojson      16 OpenStreetMap lake outlines
  pipeline/inputs/models/unet.pt            the supplied, already-trained U-Net
  _source/lake-watch/data/real/*.npz        v1 lake windows (5 lakes, 2017-2025)

Outputs in data/web/ (images + JSON) and data/derived/ (recomputed per-scene tables that
`build_db.py` loads and `verify_data.py` checks against the supplied results).
Class codes in every class PNG: 0 water, 1 vegetation, 2 built-up, 3 dry/bare, 254 cloud, 255 no data.
v1 maps use the same codes; v1 has no separate built-up class, so its "dry or built" pixels are code 3.
"""
from __future__ import annotations

import csv
import json
import re
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from lakewatch import infer, ml  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
BIG = ROOT / "data" / "big"
V1_DIR = ROOT / "_source" / "lake-watch" / "data" / "real"
LAKES_V2 = ROOT / "pipeline" / "inputs" / "lakes_osm_v2.geojson"
WEB = ROOT / "data" / "web"
DERIVED = ROOT / "data" / "derived"

PX_HA = 0.01
BUFFER_PX = 30                       # same window margin as the supplied v2 pipeline
CLOUDY = [0, 1, 3, 8, 9, 10]         # SCL codes treated as unusable
MAX_CLOUD = 0.05                     # lake-scene skipped above 5 % cloud (supplied v2 rule)
CLOUD_CODE, NODATA_CODE = 254, 255
UPSCALE = 2                          # lake images are small (tens to hundreds of px): 2x bicubic

# v1 rule thresholds, copied from _source/lake-watch/src/lakewatch/real.py
V1_WATER_MNDWI, V1_WEED_NDVI = 0.0, 0.25


def slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def to_rgb8(bands6):
    """True colour like ESA's TCI product: reflectance 0-0.2 mapped to 0-255, no extra enhancement."""
    rgb = np.stack([bands6[ml.RED], bands6[ml.GREEN], bands6[ml.BLUE]], -1).astype(np.float32)
    return (np.clip(rgb / 0.2, 0, 1) * 255).round().astype(np.uint8)


def save_jpg(arr, path, scale=1):
    img = Image.fromarray(arr)
    if scale != 1:
        img = img.resize((img.width * scale, img.height * scale), Image.BICUBIC)
    img.save(path, quality=88, optimize=True)


def save_codes(arr, path):
    Image.fromarray(arr.astype(np.uint8), mode="L").save(path, optimize=True)


def load_scenes():
    files = sorted(BIG.glob("S2*.npz"))
    if not files:
        sys.exit("No scenes in data/big/. Run: python pipeline/fetch_dataset.py")
    scenes = []
    for f in files:
        z = np.load(f)
        scenes.append({"path": f, "scene": str(z["scene"]), "date": str(z["date"]), "crs": str(z["crs"]),
                       "bounds": tuple(float(v) for v in z["bounds"]),
                       "offset_removed": bool(z["offset_removed"])})
    grids = {(s["crs"], s["bounds"]) for s in scenes}
    if len(grids) != 1:
        sys.exit(f"Scenes are on different grids: {grids}")  # the windows below assume one grid
    return sorted(scenes, key=lambda s: s["date"])


def lake_windows(crs, bounds, shape):
    """Pixel window, mask and outline for every lake, exactly as the supplied v2 pipeline cuts them."""
    from pyproj import Transformer
    from rasterio.features import rasterize
    from rasterio.transform import from_origin
    from rasterio.warp import transform_geom
    from shapely.geometry import mapping, shape as shp

    x0, y0, x1, y1 = bounds
    H, W = shape
    to_ll = Transformer.from_crs(crs, "EPSG:4326", always_xy=True)
    out = {}
    for f in json.loads(LAKES_V2.read_text())["features"]:
        name, g_ll = f["properties"]["name"], f["geometry"]
        gu = shp(transform_geom("EPSG:4326", crs, g_ll))
        bx0, by0, bx1, by1 = gu.bounds
        c0, c1 = int((bx0 - x0) / 10) - BUFFER_PX, int((bx1 - x0) / 10) + BUFFER_PX + 1
        r0, r1 = int((y1 - by1) / 10) - BUFFER_PX, int((y1 - by0) / 10) + BUFFER_PX + 1
        c0, r0, c1, r1 = max(c0, 0), max(r0, 0), min(c1, W), min(r1, H)
        wx0, wy1 = x0 + c0 * 10, y1 - r0 * 10
        wx1, wy0 = x0 + c1 * 10, y1 - r1 * 10
        mask = rasterize([(gu.__geo_interface__, 1)], out_shape=(r1 - r0, c1 - c0),
                         transform=from_origin(wx0, wy1, 10, 10)).astype(bool)
        polys = gu.geoms if gu.geom_type == "MultiPolygon" else [gu]
        outline = [[[round((x - wx0) / (wx1 - wx0), 5), round((wy1 - y) / (wy1 - wy0), 5)]
                    for x, y in p.exterior.coords] for p in polys]
        c = gu.centroid
        lon, lat = to_ll.transform(c.x, c.y)
        (lon0, lat0), (lon1, lat1) = to_ll.transform(wx0, wy0), to_ll.transform(wx1, wy1)
        out[name] = {"slice": (r0, r1, c0, c1), "mask": mask, "meta": {
            "id": slug(name), "name": name, "mapped_ha": round(mask.sum() * PX_HA, 2),
            "centroid": [round(lat, 6), round(lon, 6)],
            "geometry": mapping(shp(g_ll)),
            "window": {"crs": crs, "utm_bounds": [wx0, wy0, wx1, wy1], "width": c1 - c0, "height": r1 - r0,
                       "bounds_ll": [round(lon0, 6), round(lat0, 6), round(lon1, 6), round(lat1, 6)],
                       "image_scale": UPSCALE},
            "outline_norm": outline}}
    return out


def export_v2(scenes, lakes, net, mean, std):
    rows = []
    t0 = time.time()
    for s in scenes:
        z = np.load(s["path"])
        b, scl = z["bands"].astype(np.float32), z["scl"]
        for name, lk in lakes.items():
            r0, r1, c0, c1 = lk["slice"]
            sub, ssub, mask = b[:, r0:r1, c0:c1], scl[r0:r1, c0:c1], lk["mask"]
            p = infer.predict(net, sub, mean, std)
            cloudy = np.isin(ssub, CLOUDY)
            ok = mask & ~cloudy
            cloud = float(cloudy[mask].mean())
            row = {"lake": name, "scene": s["scene"], "date": s["date"], "year": int(s["date"][:4]),
                   "mapped_ha": round(mask.sum() * PX_HA, 2), "cloud_pct": round(cloud * 100, 1),
                   "skipped": cloud > MAX_CLOUD}
            for i, cn in enumerate(ml.CLASSES):
                row[f"{cn}_ha"] = round(((p == i) & ok).sum() * PX_HA, 2)
            rows.append(row)
            d = WEB / "lakes" / lk["meta"]["id"]
            d.mkdir(parents=True, exist_ok=True)
            save_jpg(to_rgb8(sub), d / f"{s['date']}_rgb.jpg", UPSCALE)
            codes = np.where(cloudy, CLOUD_CODE, p).astype(np.uint8)
            codes[(sub == 0).all(0)] = NODATA_CODE
            save_codes(codes, d / f"{s['date']}_class.png")
        print(f"  v2 {s['scene']}: {len(lakes)} lakes ({time.time() - t0:.0f} s)", flush=True)
    return rows


def export_city(scenes, net, mean, std):
    """One city-wide true-colour image and class map per year (clearest scene of that year)."""
    d = WEB / "city"
    d.mkdir(parents=True, exist_ok=True)
    by_year = {}
    for s in scenes:
        z = np.load(s["path"])
        cloud = float(np.isin(z["scl"], CLOUDY).mean())
        y = int(s["date"][:4])
        if y not in by_year or cloud < by_year[y][0]:
            by_year[y] = (cloud, s)
    out = []
    for y, (cloud, s) in sorted(by_year.items()):
        z = np.load(s["path"])
        b = z["bands"].astype(np.float32)
        save_jpg(to_rgb8(b), d / f"{y}_rgb.jpg")
        p = infer.predict(net, b, mean, std)
        p = np.where(np.isin(z["scl"], CLOUDY), CLOUD_CODE, p).astype(np.uint8)
        p[(b == 0).all(0)] = NODATA_CODE
        save_codes(p, d / f"{y}_class.png")
        out.append({"year": y, "scene": s["scene"], "date": s["date"], "cloud_pct": round(cloud * 100, 2)})
        print(f"  city {y}: {s['scene']}", flush=True)
    return out


def v1_classify(bands):
    """Supplied v1 rules (real.py classify), remapped to the shared codes 0 water, 1 vegetation, 3 dry/built."""
    from scipy import ndimage
    g, r, n, s = bands

    def nd(a, b):
        with np.errstate(divide="ignore", invalid="ignore"):
            return (a - b) / (a + b)
    mndwi, ndwi, ndvi = nd(g, s), nd(g, n), nd(n, r)
    cls = np.full(g.shape, 3, np.uint8)
    cls[ndvi >= V1_WEED_NDVI] = 2
    cls[((mndwi > V1_WATER_MNDWI) | (ndwi > 0)) & (ndvi < V1_WEED_NDVI)] = 1
    cls = ndimage.median_filter(cls, 3)
    return np.select([cls == 1, cls == 2], [0, 1], 3).astype(np.uint8)


def export_v1():
    """v1 lake windows: ESA true-colour image + rules class map, recomputed per-lake numbers."""
    rows = []
    for f in sorted(V1_DIR.glob("*_20*.npz")):
        z = np.load(f)
        lake, date = str(z["lake"]), str(z["date"])
        bands, scl, mask = z["bands"], z["scl"], z["lake_mask"]
        valid = ~np.isin(scl, CLOUDY) & ~np.isnan(bands).any(0)
        cls = v1_classify(np.nan_to_num(bands))
        inside = mask & valid
        rows.append({"lake": lake, "year": int(date[:4]), "date": date, "scene": str(z["scene"]),
                     "mapped_ha": round(mask.sum() * PX_HA, 1),
                     "water_ha": round(((cls == 0) & inside).sum() * PX_HA, 1),
                     "vegetation_ha": round(((cls == 1) & inside).sum() * PX_HA, 1),
                     "dry_ha": round(((cls == 3) & inside).sum() * PX_HA, 1),
                     "lake_cloud_pct": round(float(z["lake_cloud"]) * 100, 2)})
        d = WEB / "lakes" / slug(lake) / "v1"
        d.mkdir(parents=True, exist_ok=True)
        save_jpg(np.moveaxis(z["rgb"], 0, -1), d / f"{date[:4]}_rgb.jpg", UPSCALE)
        codes = np.where(valid, cls, CLOUD_CODE).astype(np.uint8)
        save_codes(codes, d / f"{date[:4]}_class.png")
        save_codes(mask.astype(np.uint8) * 255, d / "mask.png")
    return rows


def write_csv(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)


def main():
    t0 = time.time()
    WEB.mkdir(parents=True, exist_ok=True)
    scenes = load_scenes()
    first = np.load(scenes[0]["path"])
    lakes = lake_windows(scenes[0]["crs"], scenes[0]["bounds"], first["scl"].shape)
    net, mean, std = infer.load_unet()
    print(f"{len(scenes)} scenes, {len(lakes)} lakes, U-Net on {infer.device()}")

    v2_rows = export_v2(scenes, lakes, net, mean, std)
    write_csv(DERIVED / "v2_scene_rows.csv", v2_rows)
    city = export_city(scenes, net, mean, std)
    v1_rows = export_v1()
    write_csv(DERIVED / "v1_rows.csv", v1_rows)

    from pyproj import Transformer
    x0, y0, x1, y1 = scenes[0]["bounds"]
    to_ll = Transformer.from_crs(scenes[0]["crs"], "EPSG:4326", always_xy=True)
    (lon0, lat0), (lon1, lat1) = to_ll.transform(x0, y0), to_ll.transform(x1, y1)
    v1_lakes = {r["lake"] for r in v1_rows}
    meta = [{**lk["meta"], "has_v1": lk["meta"]["name"] in v1_lakes} for lk in lakes.values()]
    (WEB / "lakes.json").write_text(json.dumps(meta, separators=(",", ":")))
    (WEB / "scenes.json").write_text(json.dumps(
        [{k: s[k] for k in ("scene", "date", "offset_removed")} for s in scenes], indent=1))
    (WEB / "city" / "meta.json").write_text(json.dumps({
        "crs": scenes[0]["crs"], "utm_bounds": [x0, y0, x1, y1],
        "bounds_ll": [round(lon0, 6), round(lat0, 6), round(lon1, 6), round(lat1, 6)],
        "width": int(first["scl"].shape[1]), "height": int(first["scl"].shape[0]), "years": city}, indent=1))
    print(f"Done in {time.time() - t0:.0f} s -> {WEB}")


if __name__ == "__main__":
    main()
