# Asset inventory (discovery, 2026-12-11)

Originals stay untouched in `C:\Users\achyuth gowda m\Downloads\`. A read-only working copy of
`lake-watch-v2.zip` was extracted (path-traversal checked) to `_source/lake-watch/`.
Nothing was executed from the archives. Model files (`.pt`, `.joblib`) are pickles and were **not loaded**.

## Top-level files supplied

| File | Type | Purpose | Relevant | Usable directly | Notes |
|---|---|---|---|---|---|
| Reference infographic (chat image) | JPG | Concept poster "Bengaluru Lake Monitoring" | Yes (visual reference) | Style only | **Its numbers are not from the data**: Bellandur 2025 "Water 92.4 ha / Weeds 57.8 / Dry 28.1, ↓58 %, +320 %, +400 %". Real 2025 values: water 57.7, vegetation 256.1, dry 1.5 ha. Also claims "Downloadable PDF report", "manual annotation", "Random Forest on real data": none exist yet. |
| `MASTER_PROMPT_3D_WEBSITE.md` | Markdown | Earlier brief: static scroll-driven Three.js site | Yes | Requirements source | Also inside v2 zip `docs/`. Static, no backend: conflicts with the new brief (backend + DB). |
| `BUILD_PLAN.md` | Markdown | 8-phase build plan for v1 pipeline | Yes | Context | Identical to `docs/BUILD_PLAN.md` in zip. |
| `lake-watch.zip` (62 MB) | ZIP | v1 project | Superseded | — | Byte-identical (SHA-256) to the copy nested inside v2 zip. |
| `lake-watch-v2.zip` (132 MB) | ZIP | v1 + v2 project | **Primary source** | Yes | 146 entries, 141 MB uncompressed. |
| `WhatsApp Video 2026-12-11 at 11.30.30 AM.mp4` | MP4, 768×576, 24 fps, 19.6 s, no audio | Dashboard motion reference | Yes (style) | Inspiration only | Third-party concept by **Fuselab Creative** (watermark), drone-fleet UI "DF / THEMISTO-CAB". Do not copy branding/layout 1:1. |
| `Downloads/lake-watch/`, `Downloads/lake-watch-v2/` | folders | Earlier extractions by user | Duplicate | — | Not used. |

## Inside lake-watch-v2.zip (`_source/lake-watch/`)

### Data
| Path | Content | Usable |
|---|---|---|
| `data/real/<Lake>_<year>.npz` ×45 | 5 lakes × 2017–2025. Keys: `rgb` uint8 (3,H,W), `bands` float32 (4,H,W: green, red, NIR, SWIR), `scl` (ESA scene class), `lake_mask`, `transform`, `crs` (EPSG:32643), `scene`, `date`, `lake_cloud`, `offset_removed`. e.g. Bellandur 251×463 px | **Yes, core imagery** |
| `data/real/overview.npz` | City RGB 887×1039 px, bounds, scene, date | Yes (hero / map base) |
| `data/real/download_log.json` | 53,257,556,700 full bytes vs 28,547,084 window bytes (99.95 % saving) | Yes |
| `real_data/lakes_osm.geojson` | 5 real OSM outlines (Bellandur, Varthur = MultiPolygon) | Yes |
| `real_data/lakes_osm_v2.geojson` | 16 OSM outlines | Yes |
| v2 full scenes (860 MB) + WorldCover labels | **Not in zip** (re-download via `fetch_dataset.py`) | Missing: v2 cannot be re-run offline; only its outputs exist |

### Databases (SQLite, inspected read-only)
| DB | Tables / rows | Meaning |
|---|---|---|
| `outputs/real/lakewatch_real.db` | lakes 5, observations 45 (method `rules`, geom null), alerts 5 | **Real v1 results**. Areas only, no water polygons. Alert text has a mojibake en-dash (`2017�2019`). |
| `outputs/lakewatch.db` | lakes 5, observations 144 (ndwi/rules/ml), alerts 5 | **SIMULATED** scenes with real lake names but fake geometry/coords. Must never be shown as real. |
| `sql/postgis_schema.sql` | lakes / observations / alerts + `lake_change` view, EPSG:32643 | Design for production DB |

### Results
| Path | Content |
|---|---|
| `outputs/real/real_history.csv`, `real_results.json` | v1 rules: per lake-year water/weeds/dry ha, scene id, cloud %, IoU vs SCL (NDWI 0.663, MNDWI 0.658, rules ≈0.63) |
| `outputs/real/real_alerts.csv` | 5 alerts (Bellandur ×3, Varthur ×2), all NEEDS_HUMAN_CHECK |
| `outputs/v2/lake_history_years.csv`, `lake_history_scenes.csv` | v2 U-Net: 16 lakes, 18 scenes, 4 classes (water/vegetation/built/dry) with spread |
| `outputs/v2/alerts_v2.csv` | 7 alerts (Bellandur 2, Varthur 2, Doddanekundi 1, Hoodi 2) |
| `outputs/ml/metrics.json`, `train_log.json` | U-Net vs GBM vs baselines on 77 held-out blocks; U-Net water IoU 0.595, mIoU 0.652, acc 84.3 % (majority 58 %). Water test pixels only ≈31 k of 4.6 M. |
| `outputs/real/*.png, *.gif, report_real.html (21.8 MB)` | Figures, time-lapses, self-contained report |
| `outputs/v2/*.png, report_v2.html` | v2 figures and report |
| `outputs/results.json, report.html, fig*.png, alerts.csv, lakes.geojson` | **Simulated mode** |
| `models/unet.pt` (1.1 MB), `gbm.joblib` (4.4 MB), `unet_threshold.json` (0.8) | Trained v2 models (not loaded) |

### Code (Python)
`src/lakewatch/`: `real.py` (classify, analyse, alerts, figures, report), `v2.py` (U-Net inference on 16 lakes, alerts),
`ml.py`, `classify.py`, `indices.py`, `synth.py`, `tiling.py`, `lakes.py`, `db.py`, `change.py`, `report.py`, `pipeline.py`, `config.py`.
Root: `run.py`, `run_v2.py`, `train_models.py`, `evaluate_models.py`, `real_data/fetch_*.py`. Tests: `tests/test_core.py`, `test_ml.py` (15 tests; not run during discovery).

### Docs
`README.md`, `docs/V2_STRONG_PROJECT.md`, `PROJECT_REPORT.md`, `PRESENTATION_GUIDE.md`, `VIVA_QA.md`, `BUILD_PLAN.md`, `MASTER_PROMPT_3D_WEBSITE.md`.
README and V2 doc read in full; the other three read by headings only.

## Video analysis (WhatsApp Video, 19.6 s)
| Time | What happens | Recreate? |
|---|---|---|
| 0–1 s | Earth limb from orbit, HUD callouts, teal/orange range rings on terrain | Yes: opening orbit shot |
| 2 s | Fade to dark tilted glass panel | Transition idea |
| 3–4 s | Tilted "Mission status" card, ring gauge animating 27 % → 68 % | Yes: animated lake-health gauge |
| 5–7 s | Telemetry cards: big number counter (4,678 → 8,636) with orange fill bar, sparklines | Yes: count-up KPI cards + sparklines |
| 8–11 s | Dark 3D aerial city, aircraft model, orange sector cone, waypoint pins | Yes: dark 3D city + highlighted lake + markers |
| 12–15 s | Full dashboard: left list, centre 3D map, right status, bottom timeline bar chart | Yes: dashboard layout |
| 16–19 s | Back to Earth orbit, HUD labels pop in | Loop / intro |
Palette in video: near-black graphite, orange/red accent, teal rings. Brief asks for navy/cyan: use video for motion, not colours.

## Toolchain found
Node 24.19, npm 11.17, git 2.55, Python 3.14.7, ffmpeg. Python has numpy, matplotlib, Pillow, fastapi; **missing** rasterio, torch, scikit-learn, shapely, pyproj.
