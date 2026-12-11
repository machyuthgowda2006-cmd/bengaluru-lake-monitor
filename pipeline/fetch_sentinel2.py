"""Fetch REAL Sentinel-2 L2A imagery for each Bengaluru lake, one clear scene per dry season.

    pip install -r requirements.txt          # includes pystac-client, rasterio, shapely, pyproj
    python real_data/fetch_sentinel2.py      # 2017-2025, all lakes in lakes_osm.geojson
    python real_data/fetch_sentinel2.py --years 2024 2025 --workers 4

What it does (the NETWORK part of the project guide):
1. STAC search on the free Earth Search catalogue (AWS) by bounding box + dry-season dates.
2. For each lake and year, tries scenes from least to most cloudy and reads ONLY the
   scene-classification (SCL) window over that lake. It keeps the first scene that is
   clear over the lake itself (not just clear on average).
3. Reads only the lake's window from each Cloud-Optimised GeoTIFF (HTTP range requests)
   for the true-colour image and the green / red / NIR / SWIR bands.
4. Saves data/real/<Lake>_<year>.npz and logs how many bytes were read vs. full files.

Retries use exponential backoff. Existing files are skipped, so a broken run resumes.
Lake outlines: OpenStreetMap contributors (ODbL). Imagery: "Contains modified
Copernicus Sentinel data [year]".
"""
from __future__ import annotations

import argparse
import json
import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "real"
LAKES_FILE = Path(__file__).with_name("lakes_osm.geojson")

STAC_URL = "https://earth-search.aws.element84.com/v1"
COLLECTION = "sentinel-2-l2a"
BANDS = {"green": "green", "red": "red", "nir": "nir", "swir": "swir16"}   # name -> STAC asset
CLOUDY_SCL = [0, 1, 3, 8, 9, 10]   # no-data, saturated, cloud shadow, cloud medium/high, cirrus
BUFFER_M = 300                     # read this much land around each lake
SEASON = ("01-01", "04-30")        # dry season: same season every year, fair comparison

# GDAL settings for fast, read-only COG access over HTTP
GDAL_ENV = dict(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", AWS_NO_SIGN_REQUEST="YES",
                GDAL_HTTP_MAX_RETRY="4", GDAL_HTTP_RETRY_DELAY="2")
if os.environ.get("SSL_CERT_FILE"):  # behind a corporate / college proxy with its own CA
    GDAL_ENV["GDAL_CURL_CA_BUNDLE"] = os.environ["SSL_CERT_FILE"]


def with_retry(fn, tries=5):
    for k in range(tries):
        try:
            return fn()
        except Exception as e:                      # network hiccup -> back off and retry
            if k == tries - 1:
                raise
            time.sleep(2 ** k)
            print(f"      retry {k + 1} ({e.__class__.__name__})")


def load_lakes():
    from shapely.geometry import shape
    fc = json.loads(LAKES_FILE.read_text())
    return {f["properties"]["name"]: shape(f["geometry"]) for f in fc["features"]}


def lake_window(geom_ll, crs):
    """Lake bounds in the scene's projected CRS (metres) + buffer, snapped to the 10 m grid."""
    from rasterio.warp import transform_bounds
    x0, y0, x1, y1 = transform_bounds("EPSG:4326", crs, *geom_ll.bounds)
    x0, y0 = np.floor((x0 - BUFFER_M) / 10) * 10, np.floor((y0 - BUFFER_M) / 10) * 10
    x1, y1 = np.ceil((x1 + BUFFER_M) / 10) * 10, np.ceil((y1 + BUFFER_M) / 10) * 10
    return x0, y0, x1, y1


def read_window(href, bounds, bands=1, log=None):
    """Read one window of a COG on the 10 m grid (20 m bands are resampled)."""
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.windows import from_bounds
    x0, y0, x1, y1 = bounds
    shape = (int(round((y1 - y0) / 10)), int(round((x1 - x0) / 10)))

    def _read():
        with rasterio.Env(**GDAL_ENV), rasterio.open(href) as src:
            win = from_bounds(x0, y0, x1, y1, src.transform)
            idx = list(range(1, bands + 1))
            arr = src.read(idx, window=win, out_shape=(bands, *shape), boundless=True, fill_value=0,
                           resampling=Resampling.nearest)
            if log is not None:
                itemsize = np.dtype(src.dtypes[0]).itemsize
                log["full_bytes"] += src.width * src.height * src.count * itemsize
                log["window_bytes"] += arr.size * itemsize
            return arr if bands > 1 else arr[0]
    return with_retry(_read)


def to_reflectance(dns, item):
    """Digital numbers -> surface reflectance (0-1).

    Since processing baseline 04.00 (Jan 2022) ESA adds +1000 to every value. Some catalogue
    copies have it removed already and the `earthsearch:boa_offset_applied` flag is not always
    right, so we check the data itself: with the offset, even the darkest water pixel reads
    above ~1000; without it, dark water reads 50-400. This keeps 2017 and 2025 comparable."""
    dns = np.asarray(dns)
    valid = dns[dns > 0]
    baseline = float(item.properties.get("s2:processing_baseline", "0") or 0)
    has_offset = baseline >= 4.0 and valid.size and np.percentile(valid, 0.5) > 900
    out = (dns.astype(np.float32) - (1000 if has_offset else 0)) * 1e-4
    out[dns == 0] = np.nan
    return out, bool(has_offset)


def search_year(client, bbox, year, max_scene_cloud):
    items = client.search(collections=[COLLECTION], bbox=bbox,
                          datetime=f"{year}-{SEASON[0]}/{year}-{SEASON[1]}",
                          query={"eo:cloud_cover": {"lt": max_scene_cloud}}).item_collection()
    # the catalogue sometimes holds reprocessed copies (_0, _1, _2): keep the newest one
    best = {}
    for it in items:
        key = it.id.rsplit("_", 2)[0]
        if key not in best or it.id > best[key].id:
            best[key] = it
    # prefer dates close to mid-February so every year is compared at the same point of the season
    target = 46                                        # day of year for 15 Feb
    return sorted(best.values(), key=lambda i: abs(i.datetime.timetuple().tm_yday - target))


def fetch_lake_year(name, geom, year, items, max_lake_cloud, log):
    import warnings
    from rasterio.features import rasterize
    from rasterio.transform import from_origin
    from rasterio.warp import transform_geom
    from shapely.geometry import box, shape

    dest = OUT / f"{name}_{year}.npz"
    if dest.exists():
        return f"{name} {year}: already downloaded"
    tried = 0
    for it in items:
        if not shape(it.geometry).contains(box(*geom.bounds)):
            continue                                   # scene edge cuts the lake
        crs = f"EPSG:{it.properties['proj:epsg']}" if "proj:epsg" in it.properties else it.properties["proj:code"]
        bounds = lake_window(geom, crs)
        h, w = int(round((bounds[3] - bounds[1]) / 10)), int(round((bounds[2] - bounds[0]) / 10))
        transform = from_origin(bounds[0], bounds[3], 10, 10)
        warnings.filterwarnings("ignore", message="Dataset has no geotransform")
        lake_mask = rasterize([transform_geom("EPSG:4326", crs, geom.__geo_interface__)],
                              out_shape=(h, w), transform=transform).astype(bool)
        scl = read_window(it.assets["scl"].href, bounds, log=log)
        tried += 1
        cloud = float(np.isin(scl[lake_mask], CLOUDY_SCL).mean())
        if cloud > max_lake_cloud:
            if tried >= 15:
                break
            continue
        rgb = read_window(it.assets["visual"].href, bounds, bands=3, log=log)
        dns = np.stack([read_window(it.assets[a].href, bounds, log=log) for a in BANDS.values()])
        bands, offset_removed = to_reflectance(dns, it)
        np.savez_compressed(dest, rgb=rgb, bands=bands, scl=scl, lake_mask=lake_mask,
                            transform=np.array(transform)[:6], crs=crs, scene=it.id,
                            date=it.datetime.date().isoformat(), lake=name,
                            scene_cloud=it.properties.get("eo:cloud_cover"), lake_cloud=cloud,
                            offset_removed=offset_removed)
        return f"{name} {year}: {it.id} ({cloud:.1%} cloud over lake, tried {tried})"
    return f"{name} {year}: SKIPPED, no clear scene over the lake (tried {tried})"


def fetch_overview(items, lakes, max_lake_cloud=0.01):
    """One true-colour overview of all lakes (20 m pixels) from the latest clear scene,
    used for the location map. Reads the COG's internal overview, so it is only a few MB."""
    import rasterio
    from rasterio.warp import transform_bounds
    from rasterio.windows import from_bounds
    from shapely.geometry import box
    from shapely.ops import unary_union
    dest = OUT / "overview.npz"
    if dest.exists():
        return "overview: already downloaded"
    allg = unary_union(list(lakes.values()))
    area = box(*allg.buffer(0.012).bounds)
    for it in items:
        if not shape_of(it).contains(area):
            continue
        crs = f"EPSG:{it.properties['proj:epsg']}" if "proj:epsg" in it.properties else it.properties["proj:code"]
        b = transform_bounds("EPSG:4326", crs, *area.bounds)
        with rasterio.Env(**GDAL_ENV), rasterio.open(it.assets["visual"].href) as src:
            win = from_bounds(*b, src.transform)
            h, w = int((b[3] - b[1]) / 20), int((b[2] - b[0]) / 20)
            rgb = with_retry(lambda: src.read(window=win, out_shape=(3, h, w), boundless=True))
        if (rgb.sum(0) == 0).mean() > 0.01:
            continue
        np.savez_compressed(dest, rgb=rgb, bounds=np.array(b), crs=crs, scene=it.id,
                            date=it.datetime.date().isoformat())
        return f"overview: {it.id}"
    return "overview: no single scene covers all lakes"


def shape_of(item):
    from shapely.geometry import shape
    return shape(item.geometry)


def main():
    from pystac_client import Client
    ap = argparse.ArgumentParser()
    ap.add_argument("--years", type=int, nargs="+", default=list(range(2017, 2026)))
    ap.add_argument("--workers", type=int, default=6, help="parallel downloads")
    ap.add_argument("--max-scene-cloud", type=float, default=30)
    ap.add_argument("--max-lake-cloud", type=float, default=0.01, help="max cloudy fraction over a lake")
    a = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    lakes = load_lakes()
    xs = [v for g in lakes.values() for v in g.bounds[0::2]]
    ys = [v for g in lakes.values() for v in g.bounds[1::2]]
    bbox = [min(xs) - 0.01, min(ys) - 0.01, max(xs) + 0.01, max(ys) + 0.01]
    client = with_retry(lambda: Client.open(STAC_URL))
    log = {"full_bytes": 0, "window_bytes": 0, "results": []}

    jobs = []
    for year in a.years:
        items = with_retry(lambda: search_year(client, bbox, year, a.max_scene_cloud))
        print(f"{year}: {len(items)} candidate scenes")
        jobs += [(n, g, year, items) for n, g in lakes.items()]

    print("  " + fetch_overview(with_retry(lambda: search_year(client, bbox, max(a.years), 10)), lakes))
    t0 = time.time()
    with ThreadPoolExecutor(a.workers) as pool:
        for msg in pool.map(lambda j: fetch_lake_year(*j, a.max_lake_cloud, log), jobs):
            print("  " + msg)
            log["results"].append(msg)

    if log["full_bytes"]:
        saving = 100 * (1 - log["window_bytes"] / log["full_bytes"])
        print(f"\nRead {log['window_bytes'] / 1e6:.1f} MB of lake windows instead of "
              f"{log['full_bytes'] / 1e9:.1f} GB of full files -> {saving:.2f}% less data "
              f"({time.time() - t0:.0f} s)")
        log["saving_pct"] = saving
    old = OUT / "download_log.json"
    if old.exists():                       # keep totals across resumed runs
        prev = json.loads(old.read_text())
        for k in ("full_bytes", "window_bytes"):
            log[k] += prev.get(k, 0)
        log["saving_pct"] = 100 * (1 - log["window_bytes"] / max(log["full_bytes"], 1))
    old.write_text(json.dumps(log, indent=2))


if __name__ == "__main__":
    main()
