# One container: the built web app + the FastAPI backend + the pipeline's outputs, served from one address.
# Build from the project folder on a computer that has data/ (it is not in git):
#   docker build -t lake-monitor .
#   docker run --rm -p 7860:7860 lake-monitor            -> http://localhost:7860
# See docs/DEPLOYMENT.md. Nothing here needs an API key; the raw scenes (data/big) and the model are not included.

FROM node:24-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=7860 \
    LAKES_STATE_DB=/app/state/state.db
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/ backend/
COPY --from=web /web/dist frontend/dist
COPY data/app.db data/app.db
COPY data/web data/web
COPY data/derived data/derived
# Runs as an unprivileged user; only the state folder (accounts, reviews) and the weather cache are written.
RUN useradd --uid 1000 --create-home app && mkdir -p state && chown -R app:app state data/derived
USER app
WORKDIR /app/backend
EXPOSE 7860
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request,os; urllib.request.urlopen(f'http://127.0.0.1:{os.environ[\"PORT\"]}/api/health')"
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
