# Architecture (Phase 1 baseline)

```
pipeline/ (Python 3.12)          backend/ (FastAPI)              frontend/ (React 19 + TS, Vite 8)
 fetch_dataset.py  ──► data/big   app/main.py  /api/*  ◄──proxy── R3F (three 0.187) + drei + GSAP
 export (Phase 2)  ──► data/web   SQLite data/app.db               react-router
                   ──► data/app.db
```
- Offline: no external calls at runtime. Internet only for `pipeline/fetch_dataset.py`.
- Dev: Vite on :5173 proxies `/api` to uvicorn on :8000. Demo build: FastAPI also serves `frontend/dist` (`scripts/demo.ps1`). People's data: `data/state.db` (D26).
- `_source/` is the untouched supplied project; pipeline scripts are copied, never edited in place.
