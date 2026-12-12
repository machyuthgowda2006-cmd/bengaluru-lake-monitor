"""FastAPI entry point. Read API for lakes, history, images, alerts and facts, plus accounts (Milestone B).
Pipeline data (app.db) is read-only; people's data lives in state.db."""
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import API_PREFIX, DB_PATH, DEV_ORIGINS, FRONTEND_DIR, MEDIA_PREFIX, WEB_DATA_DIR
from .routers import alerts, auth, catalog, cyclones, lakes, reports, reviews, stats, sms, telegram, traces, uploads, weather

app = FastAPI(title="Bengaluru Lake Monitoring API", version="0.2.0")
app.add_middleware(CORSMiddleware, allow_origins=DEV_ORIGINS, allow_methods=["GET"], allow_headers=["*"])

for r in (lakes.router, alerts.router, stats.router, catalog.router, auth.router, reviews.router, reports.router, uploads.router, traces.router, weather.router, sms.router, telegram.router, cyclones.router):
    app.include_router(r, prefix=API_PREFIX)


@app.get(f"{API_PREFIX}/health")
def health() -> dict:
    """Liveness plus whether the pipeline output exists yet, so the UI can say so honestly."""
    return {
        "status": "ok",
        "database_ready": DB_PATH.exists(),
        "web_data_ready": (WEB_DATA_DIR / "lakes.json").exists(),
    }


# Satellite images and class maps exported by the pipeline (read-only static files).
WEB_DATA_DIR.mkdir(parents=True, exist_ok=True)
app.mount(MEDIA_PREFIX, StaticFiles(directory=WEB_DATA_DIR), name="media")


# The built web app, if `npm run build` has been run. Registered last so /api, /media and /docs win.
# Page links such as /lakes?lake=x get index.html (the app routes them); real files are served as they are.
@app.get("/{path:path}", include_in_schema=False)
def web_app(path: str):
    if path.startswith(API_PREFIX.strip("/") + "/") or not (FRONTEND_DIR / "index.html").exists():
        raise HTTPException(404, "Not Found")
    root = FRONTEND_DIR.resolve()
    file = (root / path).resolve()
    if path and file.is_relative_to(root) and file.is_file() and file.name != "index.html":
        # Vite names files in assets/ by content hash, so they never change; other files are revalidated
        cache = "public, max-age=31536000, immutable" if path.startswith("assets/") else "no-cache"
        return FileResponse(file, headers={"Cache-Control": cache})
    if path.startswith("assets/") or not file.is_relative_to(root):
        raise HTTPException(404, "Not Found")  # a missing asset or a path outside the build is not a page
    # the page itself is always revalidated, so a rebuilt app is never hidden behind a cached copy
    return FileResponse(root / "index.html", headers={"Cache-Control": "no-cache"})
