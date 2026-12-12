# API specification (v0.2, read-only)

Base: `http://127.0.0.1:8000` (the Vite dev server proxies `/api` and `/media`). Interactive docs: `/docs`.
All data comes from `data/app.db` (built by the pipeline). Returns **503** until the database exists.
`method` is `unet_v2` (headline) or `rules_v1` (comparison). Areas are hectares.

| Method | Path | Returns |
|---|---|---|
| GET | `/api/health` | `{status, database_ready, web_data_ready}` |
| GET | `/api/overview` | counts: lakes, v2 scenes, years, observations, alerts, alerts needing check, lakes with/without alerts |
| GET | `/api/facts` | headline figures `{key, value, source_file}` (download saving, IoU vs SCL, ML test metrics) |
| GET | `/api/city` | study-area bounds + per-year `rgb_url`, `class_url`, scene, cloud % |
| GET | `/api/lakes` | lakes sorted by area: id, name, mapped_ha, centroid, has_v1, open_alerts, latest v2 water |
| GET | `/api/lakes/details` | every lake with outline and image window (one call for the 3D map) |
| GET | `/api/lakes/{id}` | + GeoJSON outline, image window (bounds, size), outline normalised to the image |
| GET | `/api/lakes/{id}/history?method=` | yearly rows: scenes, water/vegetation/built/dry ha and spread |
| GET | `/api/lakes/{id}/images?method=` | per scene: date, cloud %, skipped, `rgb_url`, `class_url` (null if not exported) |
| GET | `/api/alerts?lake_id=&method=&status=` | alerts with message, evidence, confidence (+ note), review status |
| GET | `/api/alerts/{id}` | one alert |
| GET | `/api/scenes` | every scene used: date, product (v2 study area / v1 lake window), offset removed, lakes observed/skipped, mean lake cloud %, city image links when it is a year's city map |
| GET | `/api/yearly?year=&method=` | yearly rows for every lake (+ name, mapped_ha), optionally one year; `method` defaults to `unet_v2` |
| GET | `/api/verification` | result of `pipeline/verify_data.py` (rebuild vs supplied CSVs); 503 if not run |
| GET | `/media/...` | exported images (`data/web/`) |

### Accounts, review, uploads, ground truth, reports (Milestone B)
Changes (POST/PATCH/DELETE) need the header `X-Requested-With: lakes-app` and a session cookie (`lakes_session`).

| Method | Path | Who | What |
|---|---|---|---|
| POST | `/api/auth/login` | anyone | `{username, password}` → sets cookie; 401 wrong, 429 after 5 failures in 15 min |
| POST | `/api/auth/logout` | signed in | ends the session |
| POST | `/api/auth/register` | anyone | `{username, password ≥10}` → viewer account, 409 if taken |
| GET | `/api/auth/session` | anyone | `{user}` or `{user: null}` (always 200) |
| GET | `/api/auth/me` | signed in | the user (401 otherwise) |
| GET / PATCH | `/api/users`, `/api/users/{id}` | admin | list; change `role` / `active` |
| GET | `/api/audit?limit=` | admin | latest audit entries |
| PATCH | `/api/alerts/{id}/review` | analyst | `{status: CONFIRMED / DISMISSED / NEEDS_HUMAN_CHECK, note, evidence?}` |
| GET / POST | `/api/uploads` | anyone / analyst | list; multipart `name` + `file` (.geojson ≤1 MB) → 201 with area and UTM rings |
| DELETE | `/api/uploads/{id}` | uploader or admin | remove |
| GET / POST | `/api/traces` | anyone / analyst | list; `{lake_id, date, width, height, runs}` (run-length water mask) |
| GET / DELETE | `/api/traces/{lake_id}/{date}` | anyone / tracer or admin | one trace with its runs; remove |
| GET | `/api/accuracy` | anyone | per-method `tp, fp, fn, iou, precision, recall, f1`, per trace; empty with no traces |
| GET | `/api/reports/lake/{id}.pdf`, `/api/reports/city.pdf` | anyone | PDF reports |
| GET | `/api/reports/yearly.csv?method=`, `/api/reports/alerts.csv`, `/api/reports/lakes.geojson` | anyone | downloads |

### Rain forecast (add-on B1)
| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/weather` | anyone | saved forecast (`forecast` or null), `age_minutes`, `is_current` (≤ 3 h old), `advisories` (days ≥ 64.5 mm, IMD heavy and up), `imd_bands`, `official_sources`, `conditions_are_now` (≤ 60 min old); each lake has `now` (current conditions, see the data dictionary). Never goes online. |
| POST | `/api/weather/refresh` | analyst | fetches all lakes from Open-Meteo (one request for forecast and current conditions, 10 s timeout) and saves it; a forecast under 10 min old is kept (`refreshed: false`); 502 with the reason if the fetch fails (saved forecast unchanged). Audited. |

### Cyclones near India (GDACS)
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/cyclones` | anyone | saved GDACS list (`saved` or null), `age_minutes`, `is_current` (≤ 3 h), `terms`, `official_sources`. Never goes online. |
| POST | `/api/cyclones/refresh` | analyst | fetches GDACS's storm list and the track of each North Indian Ocean storm (at most 8); a list under 10 min old is kept; 502 with the reason if GDACS fails (saved list unchanged). Audited. |

### SMS Alert Centre, demo mode only (add-on B2)
Nothing here sends a message or uses the network. Numbers must be `+91 00000 0000N` (fake); anything else is 422.

| Method | Path | Who | What |
|---|---|---|---|
| GET / POST | `/api/sms/contacts` | anyone / analyst | list; `{name, number}` → 201, 409 duplicate or more than 10 |
| DELETE | `/api/sms/contacts/{id}` | analyst | remove a demo contact |
| GET | `/api/sms/preview?kind=alert\|rain&ref=` | anyone | message text, `chars`, `encoding`, `segments`; `ref` = alert id or `lake_id:date` (404 without a rain advisory) |
| POST | `/api/sms/test` | analyst | `{contact_id, kind, ref}` → stored demo message with simulated `status` |
| GET / DELETE | `/api/sms/history` | anyone / analyst | demo messages, newest first, with `status` queued → sent → delivered (or failed for numbers ending 0); clear all |

### Telegram alerts (real messages to the owner's own chat)
Settings come from `python -m app.manage telegram-setup` (token typed hidden, saved to git-ignored
`data/telegram.json`) or `LAKES_TELEGRAM_BOT_TOKEN` + `LAKES_TELEGRAM_CHAT_ID`. No route returns the token.

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/telegram/status` | analyst | `{configured, chat_name, problem}` |
| GET | `/api/telegram/preview?kind=alert\|rain&ref=` | analyst | the exact text that would be sent; nothing is sent |
| POST | `/api/telegram/test` | analyst | sends a test message → 201 stored row |
| POST | `/api/telegram/send` | analyst | `{kind, ref}` → 201; 409 not set up, 429 under 1.5 s since the last message, 502 Telegram refused or unreachable (audited) |
| GET | `/api/telegram/history` | analyst | sent messages, newest 50 |

Errors: 404 unknown lake/alert (and `/`, which has no page: use `/docs`), 422 bad `method`/`status`/`year`, 503 pipeline not run.
Coming in Milestone B: auth, alert review (PATCH), uploads, report downloads.
