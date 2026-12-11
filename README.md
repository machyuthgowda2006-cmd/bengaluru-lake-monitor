# Bengaluru Lake Monitoring

Satellite-based lake health monitoring and early alerts for Bengaluru lakes (Sentinel-2, 2017–2025),
with a 3D web dashboard. Built on the `lake-watch` pipeline (read-only copy in `_source/`).
Project context: `docs/PROJECT_MEMORY.md`. Plan: `docs/DEVELOPMENT_PLAN.md`.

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
(`-Port 8011` if 8000 is busy, `-Rebuild` after frontend changes).

First admin account (asks for the password, nothing is stored in files):
```powershell
cd backend; ..\.venv\Scripts\python.exe -m app.manage create-user <your-name> --role admin
```
Ground truth needs the rules class maps once: `.venv\Scripts\python.exe pipeline\export_rules_masks.py`.

The map files in `frontend/public/map/` are already built and need no internet. To rebuild them (needs internet,
see `frontend/public/map/SOURCES.md`): `python pipeline\build_boundaries.py NE_DIR OSM_JSON` for the boundaries, and
`node scripts\extract-basemap.ts https://build.protomaps.com/YYYYMMDD.pmtiles` in `frontend\` for the street map.

## Tests
```powershell
cd backend; ..\.venv\Scripts\python.exe -m pytest -q
```
Pipeline: `.venv\Scripts\python.exe -m pytest -q pipeline/tests`. Frontend unit tests (Node 24+): `cd frontend; npm test`. Browser tests (Playwright + axe, uses installed Edge, own ports 8010/5174): `cd frontend; npm run test:e2e`.

## Layout
- `backend/`  FastAPI + SQLite API
- `frontend/` React + TypeScript + React Three Fiber
- `pipeline/` data download and export scripts
- `data/`     generated data (not committed)
- `docs/`     project memory and specs
