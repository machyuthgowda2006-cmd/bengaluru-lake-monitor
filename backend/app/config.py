"""Paths and settings shared by the API. Everything is local and offline."""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "data"
# Overridable so tests can point at a throwaway fixture database.
DB_PATH = Path(os.environ.get("LAKES_DB", DATA_DIR / "app.db"))
WEB_DATA_DIR = Path(os.environ.get("LAKES_WEB_DIR", DATA_DIR / "web"))
DERIVED_DIR = Path(os.environ.get("LAKES_DERIVED_DIR", DATA_DIR / "derived"))
# The built web app (npm run build). When it exists the API serves it too: one address for the demo.
FRONTEND_DIR = Path(os.environ.get("LAKES_FRONTEND_DIR", ROOT / "frontend" / "dist"))
# People and their actions (accounts, sessions, audit, reviews, uploads, traces). Not rebuilt by the pipeline.
STATE_DB_PATH = Path(os.environ.get("LAKES_STATE_DB", DATA_DIR / "state.db"))
SESSION_COOKIE = "lakes_session"
# Set LAKES_SECURE_COOKIE=1 when the app is served over HTTPS (hosted); the offline demo is plain http://localhost.
SECURE_COOKIE = os.environ.get("LAKES_SECURE_COOKIE", "") == "1"
SESSION_HOURS = 8
# Every request that changes something must carry this header. Browsers cannot add a custom header to a
# cross-site request without a CORS preflight, which this API does not allow, so it blocks CSRF.
CSRF_HEADER, CSRF_VALUE = "X-Requested-With", "lakes-app"

API_PREFIX = "/api"
MEDIA_PREFIX = "/media"
# Vite dev server; the built frontend is served from the same origin in production.
DEV_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
METHODS = ("unet_v2", "rules_v1")
