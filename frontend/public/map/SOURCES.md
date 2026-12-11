# Map data sources

`boundaries.json` is built by `pipeline/build_boundaries.py` (2026-12-11) from:

- **India outline and states/union territories:** Natural Earth 5.1.1, 1:10m Cultural Vectors
  (`ne_10m_admin_0_countries_ind`, the India point-of-view edition, and `ne_10m_admin_1_states_provinces`).
  Public domain. Made with Natural Earth.
  - The parts of India's official outline that the state layer leaves out are assigned per India's official map.
    The area Natural Earth names Azad Kashmir goes to Jammu and Kashmir; Gilgit-Baltistan and Aksai Chin go to
    Ladakh.
  - Simplified to about 1 km for display.
- **Bengaluru city boundary:** OpenStreetMap relation 7902476 ("Bengaluru", Wikidata Q1355), fetched from the
  Overpass API on 2026-12-11. © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
  Simplified to about 40 m.

These boundaries are for orientation in the intro only; no measurement uses them.

## Offline street map (A2)

- **`bengaluru.pmtiles`** (45.9 MB, 1,719 vector tiles) was cut on 2026-12-11 from the Protomaps daily
  basemap build `https://build.protomaps.com/20261211.pmtiles` by `scripts/extract-basemap.ts`. It covers
  India at zoom 0–6, Karnataka at 7–10, and the Bengaluru city boundary's box at 11–15.
  Data © OpenStreetMap contributors, ODbL 1.0, as a Produced Work. Tiles by Protomaps. The map shows
  "© OpenStreetMap contributors" and "Protomaps".
- **`glyphs/`**: Noto Sans Regular, Medium and Italic label glyphs (Latin, Latin Extended, punctuation)
  from `github.com/protomaps/basemaps-assets`. SIL Open Font License 1.1 (`glyphs/OFL.txt`).
- **`sprites/`**: the Protomaps v4 dark icon sheet from the same repository. Derived from the MIT-licensed
  tangrams/icons.
- The map style comes from the `@protomaps/basemaps` npm package (BSD-3-Clause). The app makes no network
  request for map data at runtime.
