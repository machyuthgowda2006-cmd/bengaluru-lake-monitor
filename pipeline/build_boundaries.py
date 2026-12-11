"""Offline boundary file for the opening flight: India (official outline), its 36 states/UTs, Karnataka and the
Bengaluru city boundary, simplified for display on the globe. Writes frontend/public/map/boundaries.json.

Inputs (downloaded once by hand, see frontend/public/map/SOURCES.md):
  NE_DIR    folder with Natural Earth 5.1.1 adm0/ne_10m_admin_0_countries_ind.* and adm1/ne_10m_admin_1_states_provinces.*
  OSM_JSON  Overpass `out geom` result for OSM relation 7902476 (Bengaluru)

    python pipeline/build_boundaries.py NE_DIR OSM_JSON

India's states follow India's official map: the parts of India's outline that Natural Earth's state layer leaves
out go to Jammu and Kashmir (the area Natural Earth names Azad Kashmir) and to Ladakh (Gilgit-Baltistan, Aksai Chin).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from shapely.geometry import LineString, MultiPolygon, Polygon
from shapely.ops import polygonize, unary_union

from shapefile_lite import read_dbf, read_polygons

OUT = Path(__file__).resolve().parents[1] / "frontend" / "public" / "map" / "boundaries.json"
TOL_COUNTRY, TOL_STATE, TOL_CITY = 0.01, 0.01, 0.0004   # degrees (~1 km, ~1 km, ~40 m)
MIN_RING_DEG2 = 1e-6   # keep small islands (Lakshadweep atolls are ~0.0002 deg2); drop only slivers


def _poly(rings) -> Polygon | MultiPolygon:
    return unary_union([Polygon(r).buffer(0) for r in rings if len(r) > 3])


def _rings(geom, tol: float) -> list[list[list[float]]]:
    g = geom.simplify(tol, preserve_topology=True)
    polys = g.geoms if isinstance(g, MultiPolygon) else [g]
    return [[[round(x, 4), round(y, 4)] for x, y in p.exterior.coords]
            for p in polys if not p.is_empty and p.area >= MIN_RING_DEG2]


def _admin1(ne: Path, country: str) -> dict[str, Polygon | MultiPolygon]:
    attrs = read_dbf(ne / "adm1" / "ne_10m_admin_1_states_provinces.dbf")
    shapes = read_polygons(ne / "adm1" / "ne_10m_admin_1_states_provinces.shp")
    return {r["name"]: _poly(s) for r, s in zip(attrs, shapes) if r["adm0_a3"] == country}


def _bengaluru(osm_json: Path):
    rel = next(e for e in json.loads(osm_json.read_text(encoding="utf-8"))["elements"] if e["type"] == "relation")
    lines = [LineString([(p["lon"], p["lat"]) for p in m["geometry"]])
             for m in rel["members"] if m["type"] == "way" and m.get("role") in ("outer", "") and "geometry" in m]
    return unary_union(list(polygonize(unary_union(lines)))), rel


def main(ne_dir: str, osm_json: str):
    ne = Path(ne_dir)
    a0 = read_dbf(ne / "adm0" / "ne_10m_admin_0_countries_ind.dbf")
    s0 = read_polygons(ne / "adm0" / "ne_10m_admin_0_countries_ind.shp")
    india = _poly(next(s for r, s in zip(a0, s0) if r["ADM0_A3"] == "IND"))

    states = _admin1(ne, "IND")
    gap = india.difference(unary_union(list(states.values())))
    ajk = _admin1(ne, "PAK").get("Azad Kashmir")
    if ajk is not None:
        states["Jammu and Kashmir"] = unary_union([states["Jammu and Kashmir"], gap.intersection(ajk.buffer(0.02))])
        gap = gap.difference(ajk.buffer(0.02))
    states["Ladakh"] = unary_union([states["Ladakh"], gap.intersection(india.difference(states["Jammu and Kashmir"]))
                                    .buffer(0)])
    city, rel = _bengaluru(Path(osm_json))
    if not states["Karnataka"].contains(city.representative_point()):
        sys.exit("Bengaluru boundary is not inside Karnataka: wrong OSM relation?")

    out = {
        "sources": {
            "india_and_states": "Natural Earth 5.1.1, 1:10m, India point of view (public domain); "
                                "areas outside the state layer assigned per India's official map",
            "bengaluru": f"OpenStreetMap relation {rel['id']} ({rel['tags'].get('name')}), (c) OpenStreetMap "
                         "contributors, ODbL",
        },
        "india": _rings(india, TOL_COUNTRY),
        "states": [{"name": n, "rings": _rings(g, TOL_STATE)} for n, g in sorted(states.items())],
        "karnataka": _rings(states["Karnataka"], TOL_STATE / 2),
        "bengaluru": _rings(city, TOL_CITY),
        "labels": {
            "India": [78.9, 22.6],
            "Karnataka": [round(c, 3) for c in states["Karnataka"].representative_point().coords[0]],
            "Bengaluru": [round(c, 3) for c in city.representative_point().coords[0]],
        },
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    print(f"{OUT}: {OUT.stat().st_size / 1024:.0f} KB, {len(out['states'])} states/UTs, "
          f"Bengaluru {city.area * 111 * 111:.0f} km2 approx")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
