# Bengaluru Lake Monitoring

Satellite-based lake health monitoring and early alerts for 16 Bengaluru lakes (Sentinel-2, 2017–2025), with a 3D web
dashboard. Built on the `lake-watch` pipeline (read-only copy in `_source/`).
Project context: `docs/PROJECT_MEMORY.md`. Plan: `docs/DEVELOPMENT_PLAN.md`.

## Problem and objectives
Bengaluru's lakes shrink, dry out, fill with weed or are built on, and field checks cannot watch all of them every
year. This project measures each lake's water, vegetation, built-up and dry area from free satellite images, every
year from 2017 to 2025, and raises **leads to verify** when a lake changes sharply.

- Map water and land cover inside each lake boundary with a trained U-Net, and a simple index-rule method to compare.
- Compare years, flag sharp losses of open water, dry lake beds, weed cover and dry or built land inside the boundary.
- Show it all in a dashboard anyone can read: map, satellite images, history, alerts, reports.
- Never overclaim: an alert is a lead for a human to check (status NEEDS_HUMAN_CHECK), not proof of encroachment.
  Dry land can be desilting or restoration work.

## What it does (all working, all from real data)
| Area | What you get |
|---|---|
| Satellite imagery | 18 Sentinel-2 L2A scenes (tile 43PGQ, two dry-season dates a year, 2017–2025) cut to the study area; true-colour and class images for every lake and date |
| Lake boundaries | 16 OpenStreetMap lake polygons; outlines on the map and on every image |
| AI/ML | U-Net (4 classes) runs on every lake window; GPU if present. Rules (NDWI/MNDWI) for 5 lakes as a comparison |
| Clouds | Scene Classification Layer: cloud and shadow pixels are excluded, and a lake-scene over 5 % cloud is skipped (18 of 288 lake-scenes) |
| Change detection | Yearly water, vegetation, built-up and dry hectares; 12 alerts (7 U-Net, 5 rules), each with its evidence and dates |
| Dashboard | 3D globe intro, offline street map, lake explorer, two-year comparison, time-lapse, land-cover charts, alert review |
| Reports | Per-lake and city PDF, CSV and GeoJSON downloads, generated from the database |
| Ground truth | In-app tracing tool; accuracy against your traces appears once traces are saved (none yet) |
| Extras | Rain forecast advisories and weather now per lake (Open-Meteo, IMD bands, offline cache), cyclones near India on the map (GDACS, offline cache), live rain radar and cloud layers on the map (RainViewer, NASA GIBS; off by default, need internet, never saved), SMS alert centre in demo mode (sends nothing), real Telegram alerts to your own chat (free; setup: `python -m app.manage telegram-setup` in `backend`) |

## Model and accuracy (measured, not estimated)
- **U-Net**: 10 input channels (6 bands + NDWI, MNDWI, NDVI, NDBI), 4 classes (water, vegetation, built-up, dry), trained by the supplied
  pipeline on ESA WorldCover labels. Checkpoint `pipeline/inputs/models/unet.pt` (1 MB), loaded with
  `torch.load(weights_only=True)`.
- Test set (77 held-out blocks, 4.6 M pixels), from `_source/lake-watch/outputs/ml/metrics.json`:

  | Method | Water IoU | Water F1 | Macro IoU (4 classes) | Pixel accuracy |
  |---|---|---|---|---|
  | U-Net | 0.595 | 0.746 | 0.652 | 0.843 |
  | Gradient boosting | 0.490 | 0.658 | 0.601 | 0.825 |
  | NDWI > 0 (rule) | 0.476 | 0.645 | – | – |

  Majority-class accuracy is 0.58. These labels are ESA WorldCover, not hand-traced ground truth: accuracy against
  manual traces needs traces saved in the Trace page.
- **Reproduced here**: re-running the U-Net on a real scene gives the same class maps and hectares the app serves
  (100 % pixel agreement, 0.00 ha difference for all 16 lakes on the RTX 5050), checked by
  `pipeline/tests/test_model_inference.py`. `pipeline/verify_data.py` checks every database number against the
  supplied results.

## Architecture
`pipeline/` (download, U-Net inference, export) → `data/app.db` + `data/web/` (images) → `backend/` FastAPI API
(SQLite; people's data in `data/state.db`) → `frontend/` React + TypeScript (Vite), React Three Fiber, MapLibre.
Details: `docs/ARCHITECTURE.md`, API: `docs/API_SPECIFICATION.md`, data: `docs/DATA_DICTIONARY.md`.

## First-time setup (Windows)
```powershell
uv venv --python 3.12 .venv
uv pip install --python .venv\Scripts\python.exe -r backend\requirements.txt -r pipeline\requirements.txt
npm --prefix frontend install
```

## Run (offline)
```powershell
powershell -ExecutionPolicy Bypass -File scripts\start.ps1
```
Then open http://localhost:5173. If port 8000 or 5173 is already used by another program, the script stops and says so;
pick free ports with `-ApiPort 8010 -WebPort 5174` and open http://localhost:5174.

Demo (one address, production build served by FastAPI): `powershell -ExecutionPolicy Bypass -File scripts\demo.ps1`
(`-Port 8011` if 8000 is busy, `-Rebuild` after frontend changes). Presentation checklist (GPU setting, warm-up):
`docs/GEOGRAPHIC_3D_AND_RAIN_ALERTS_ADDENDUM.md`, "Presentation-day checklist".

The film is followed by the login page; choose Create account there for a viewer account (works offline).
First admin account (asks for the password, nothing is stored in files):
```powershell
cd backend; ..\.venv\Scripts\python.exe -m app.manage create-user <your-name> --role admin
```
Ground truth needs the rules class maps once: `.venv\Scripts\python.exe pipeline\export_rules_masks.py`.

The map files in `frontend/public/map/` are already built and need no internet. To rebuild them (needs internet,
see `frontend/public/map/SOURCES.md`): `python pipeline\build_boundaries.py NE_DIR OSM_JSON` for the boundaries, and
`node scripts\extract-basemap.ts https://build.protomaps.com/YYYYMMDD.pmtiles` in `frontend\` for the street map.

## Configuration
No API keys are needed. Optional environment variables (defaults in `backend/app/config.py`): `LAKES_DB`,
`LAKES_STATE_DB`, `LAKES_WEB_DIR`, `LAKES_DERIVED_DIR`, `LAKES_FRONTEND_DIR`, and `LAKES_SECURE_COOKIE=1` when served
over HTTPS.

## Tests
```powershell
cd backend; ..\.venv\Scripts\python.exe -m pytest -q
```
Pipeline and model: `.venv\Scripts\python.exe -m pytest -q pipeline/tests`. Data check: `.venv\Scripts\python.exe
pipeline\verify_data.py`. Frontend unit tests (Node 24+): `cd frontend; npm test`. Browser tests (Playwright + axe,
uses installed Edge, own ports 8010/5174): `cd frontend; npm run test:e2e` (`$env:E2E_PROD=1` for the built app).
Latest results: `docs/PROGRESS.md`.

## Deployment
Runs offline on the laptop (recommended for the presentation). Optional hosting with Docker: `docs/DEPLOYMENT.md`.

## Data and backups
Not in git: `data/` (882 MB: raw scenes 834 MB, web images 48 MB, databases), `_source/` (supplied originals,
136 MB) and the model. They are rebuildable from `_source` and free downloads (`pipeline/fetch_dataset.py`,
`export_web.py`, `build_db.py`) but slow to rebuild: keep the USB copy of the whole folder up to date.

## Limitations
- One cloud-free dry-season pair of scenes per year: short events between images are missed.
- 10 m pixels: small lakes and narrow encroachments along the edge are near the limit of what can be seen.
- Accuracy is measured against ESA WorldCover labels, not field truth; no manual traces saved yet.
- Alerts are rule thresholds on yearly areas; they cannot tell encroachment from desilting or restoration.
- Rain advisories use a global forecast model and are not official warnings.

## Future work
Hand-traced ground truth for 10–15 images and accuracy from it; more scenes per year (monsoon, with cloud masking);
Sentinel-1 radar for cloudy months; more lakes; field verification notes attached to alerts.

## Layout
- `backend/`  FastAPI + SQLite API
- `frontend/` React + TypeScript + React Three Fiber + MapLibre
- `pipeline/` data download, model inference and export scripts
- `data/`     generated data (not committed)
- `docs/`     project memory, specs, decisions, progress
