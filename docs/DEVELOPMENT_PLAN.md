# Development plan (presentation in 1–2 weeks, from 2026-12-11)

Rule: every milestone ends with a working, demo-able app. If time runs out, we present the last finished milestone.

## Milestone A: Demo-ready core (days 1–5) — must have
| Phase | Work | Done when |
|---|---|---|
| 1 Foundation | Repo layout (`backend/`, `frontend/`, `pipeline/`), git, one-command start, CLAUDE/docs | `start` opens app + API offline |
| 2 Data | Re-download v2 scenes; export per-lake windows, class maps, outlines (16 lakes); import v1+v2 histories and alerts into new SQLite; fix alert text encoding | Script reproducible; numbers match source CSVs (scripted check) |
| 3 Backend | FastAPI: lakes, history, alerts, stats, imagery endpoints; tests | API tests pass |
| 5–6 3D | Opening (Earth → India → Bengaluru → lakes), 3D city map from real overview, lake fly-to, class overlays, year slider | Smooth on RTX 5050; lite mode works |
| 7 Dashboard pages | Overview, 3D Map, Lake Explorer, Historical Change, Alerts, Time-lapse, Dataset & Sources | All read live API data |

## Milestone B: Full features (days 6–9) — should have
| Phase | Work |
|---|---|
| Accounts | Register/login, roles (admin/analyst/viewer), argon2 hashing, sessions, audit log |
| Uploads | GeoJSON outlines + GeoTIFF/NPZ scenes, validated, tagged "user-supplied" |
| Alert review | Admin/analyst: Needs check → Confirmed/Dismissed + note and evidence |
| Ground truth | Tracing page; owner traces 10–15 images (~2 h, by day 7); true IoU/precision/recall/F1 for rules, GBM, U-Net |
| Reports | Backend PDF (per lake + city), CSV, GeoJSON; pages Satellite Viewer, Water & Vegetation, Reports, Admin/Settings |

## Milestone C: Polish (days 10–12) — if time allows
Random Forest baseline on traced labels, GPU U-Net retraining, extra animations, 390 px mobile polish,
full QA pass (console, number check, fps, reduced motion, no-WebGL), presentation script.

## First to cut if late
Milestone C, then GPU retraining, then uploads of GeoTIFF (keep GeoJSON uploads). Never cut: data accuracy checks, honesty labels.
