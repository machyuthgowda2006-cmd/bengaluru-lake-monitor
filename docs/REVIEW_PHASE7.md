# Review: Milestone A / Phase 7 and the UI/UX layer (2026-12-11)

Scope: everything built up to and including Phase 7 and the UI/UX/accessibility supplement. Done before
Milestone B, at the owner's request. Only confirmed bugs were fixed; nothing structural was changed.

## How it was reviewed

- **Code:** read every Phase 7 file (backend `catalog.py`, `main.py`, `db.py`, `config.py`; frontend `App.tsx`,
  the six new pages, `LakePage`, `Sidebar`, `Lightbox`, `Status`, `lib/*`, CSS, e2e tests, `start.ps1`).
- **"36 changed files":** the repository has no commits yet (`git status` shows all 99 files as new), so there
  is no git diff to compare against. Files were taken from the modification dates of the last day instead.
  `.gitignore` is correct: the 880 MB `data/`, `_source/`, `.venv`, the model weights and test output are excluded.
- **API:** every route was called directly, including bad inputs and path-traversal attempts.
- **Database:** opened read-only; integrity, foreign-key and orphan-row checks.
- **Browser:**
  - 38 new automated browser tests: offline, errors, every control, and 200 % zoom / 1920 px layouts.
  - Hand checks in the in-app browser at 1440×900, 360×740 and 375×812.
- **Demo:** the start script was run for real on spare ports, then stopped.

## Working

| Area | Result |
|---|---|
| 9 data pages | Overview, 3D map, Lake explorer, Alerts, Satellite images, Historical change, Water & vegetation, Time-lapse and Data & sources all load by direct link and through the sidebar, at 320, 720, 768, 1440 and 1920 px |
| Sidebar | All 11 links work, mark the current page (`aria-current`) and keep the selected lake |
| Filters and selects | Alerts method and confidence; Change lake / From / To / layer; Lake explorer lake picker, method, scene date and slider; Time-lapse speed |
| Buttons that change state | "Show on map" opens the lake at the alert's year; "Show YEAR" moves the year bar; Cover rows open the lake; Zoom in, Zoom out and Re-centre move the 3D camera; Time-lapse Play, Pause, Previous and Next |
| "View larger" dialog | Opens; keeps Tab inside; closes on Esc, a click outside or Close; puts focus back on the button that opened it |
| Intro | Plays on a first visit; Skip ends it and is remembered for the session |
| Motion | Keyframe animations use only `transform` / `opacity`; the OS reduced-motion setting is honoured; the in-app switch overrides it and is remembered after a reload; the Time-lapse never starts by itself |
| Accessibility | axe (WCAG 2.0–2.2 A/AA) finds no serious or critical issues on any page, desktop or phone; skip link; one `h1`; landmarks; live regions |
| Offline | With every non-local request blocked, all 9 pages load with no failures. Fonts, globe textures and satellite images are all local files |
| Frontend ↔ backend | Vite proxies `/api` and `/media` to the API; every page's requests return 200 |
| Database | `integrity_check` ok, no foreign-key errors, no orphan observations: 16 lakes, 24 scenes (18 v2 + 6 v1), 333 observations, 186 yearly rows, 12 alerts (7 U-Net + 5 rules) |
| Figures | Data & sources numbers match `metrics.json` and `verification.json` (verification passed, largest gap 0.04 ha) |
| Start script | Starts the API and web app; the page, API and images all respond through it (tested on ports 8011 / 5175) |

## Fixed in this review (confirmed bugs)

1. **The offline demo would fail on this laptop.** Another app (`apps.api.main`) uses port 8000. `start.ps1` always
   used 8000, so the API failed to start and the web app sent its requests to the other program. The script now
   takes `-ApiPort` / `-WebPort` and stops with a clear message when a port is busy.
2. **Button radio groups had no arrow-key support.** Five groups were announced as radio groups, but each option
   was its own Tab stop and arrow keys did nothing (Method on Lake explorer and Alerts, Scene date, Image layer,
   Speed). The spec claimed otherwise. Added a shared handler (`lib/radioGroup.ts`): one Tab stop, arrow keys,
   Home and End.
3. **Misleading change colours.** Historical change coloured every increase green and every decrease red, which
   reads as "good" for more built-up or dry ground. Now neutral; the +/− sign carries the direction.
4. **Error text showed "[object Object]"** when the API rejected a request (422). The real message is now shown.
5. **Colour transitions broke the motion rule.** Buttons faded their colours over 0.15 s; the supplement allows
   only `transform` and `opacity`. Colour changes are now instant.
6. **The rules (v1) option gave its reason only as a mouse tooltip** when disabled. The reason is now written on
   the page.
7. **Wording:**
   - "Open water vs weeds" became "Open water vs vegetation" (vegetation can also be marsh or shoreline).
   - Overview "Satellite scenes" became "Satellite scenes (U-Net)", so the 18 doesn't look like it contradicts
     the 24 on the Satellite page.
8. **Performance:** the first download was 692 kB because the loader pulled three.js in early. The loader is now
   lazy-loaded: 308 kB first (96 kB gzipped), and the 3D code follows separately.
9. **Docs:**
   - The three Phase 7 endpoints were missing from `API_SPECIFICATION.md`; now added.
   - The motion line in the UI spec now matches the code.

## Broken

Nothing known after the fixes above.

## Missing (not built yet)

- **Built frontend served by FastAPI.** `ARCHITECTURE.md` and `config.py` say the demo build has FastAPI serve
  `frontend/dist` from one address, "Phase 7". It was not done: the demo still needs the Vite dev server. This is
  a small change in `main.py`, but it changes how the demo runs, so it is waiting for your OK. It would also
  remove the slow first load after a restart (about 15 s while Vite prepares its files).
- **Milestone B, as planned:**
  - login and logout, so there are no login/logout animations to test yet;
  - accounts and roles;
  - uploads;
  - alert review;
  - lake tracing;
  - the Reports and Admin pages, which currently say "built in Milestone B";
  - PDF/CSV/GeoJSON export.

## Visual problems (minor, not fixed)

- **Phone:** the sidebar becomes one horizontally scrolling row (about 1,540 px wide). The Reduce motion switch
  and the Sentinel/OSM credit sit at its far end: reachable by swiping or Tab, but easy to miss.
- **Phone, Time-lapse:** the "Next" button wraps onto its own line.
- **Historical change:** the two side-by-side images are small inside the panel (View larger shows them full size).
- **Loader:** shows "0 / … files" until three.js knows how many files it will load.

## Backend

- No defects found.
- `GET /` returns `{"detail":"Not Found"}`. This is expected: the API has no page at `/`; its routes are under
  `/api`, `/media` and `/docs`. On `localhost:8010` you were looking at the bare API server, not the web app (5174).
- `GET /openapi.json` takes about 0.43 s the first time; every other route answers in under 0.1 s.
- Bad input gets proper errors: 404 for an unknown lake, 422 for a bad year or method.

## Security

- The API only listens on `127.0.0.1`; there is no write endpoint, and the database is opened read-only.
- SQL uses bound parameters.
- Path traversal on `/media` (`..`, `%2e%2e`) returns 404.
- Cross-origin access is allowed only from `localhost:5173`; other origins get no access header.
- No secrets in the code; `.env`, the database and the model weights are git-ignored.
- `npm install` reported 0 vulnerabilities. Python packages were not audited (`pip-audit` is not installed).
- Open for Milestone B:
  - there is no authentication yet;
  - `/docs` is public (fine for a local demo);
  - uploads will need size, type and path checks.

## Performance

- **Bundles:** first download 308 kB (96 kB gzipped); the 3D scene 673 kB (191 kB gzipped) plus a 383 kB shared
  three.js chunk, loaded in parallel. Everything is served locally.
- **Data on first load:**
  - `/api/lakes/details` is 91 kB;
  - local images take 25–40 ms each;
  - `data/web` is 46 MB in total, but only one year's city images load at a time.
- **Not measured:**
  - frame rate on the RTX 5050 (the in-app browser throttles animation);
  - memory over a long session.

## Tests

| Suite | Result |
|---|---|
| TypeScript (`tsc -b`) | passes |
| Production build | passes (chunk-size warning only) |
| Frontend unit (node:test) | 6 / 6 |
| Backend (pytest) | 13 / 13 |
| Pipeline (pytest) | 5 / 5 |
| Browser (Playwright + axe) | 90 / 90 |

The browser suite grew from 52 to 90:
- `health.spec.ts`: 9 pages offline, with no console, request or HTTP errors;
- `controls.spec.ts`: 11 tests covering every kind of control;
- 18 more layout runs at 200 % zoom (720×450) and 1920×1080.

What the 52 original tests did not cover (now covered): sidebar links, filters, selects, arrow keys in button
groups, "show on map", Show year, Cover rows, Time-lapse stepping and speed, the map buttons actually moving the
camera, closing the dialog by clicking outside or on Close, the intro and Skip, offline use, console and network
errors, 200 % zoom, 1920 px.

Still not covered by any automated test:
- screen readers (NVDA, Narrator);
- real touch gestures (drag-rotate and pinch on the map);
- frame rate;
- text contrast over the moving map (axe checks against the panel colour);
- the production build (tests run against the dev server);
- the WebGL-unavailable fallback image;
- the start script, which was tested by hand only.

Dev-only note: React's development mode runs each data fetch twice and cancels the first, which shows as
`ERR_ABORTED` in the network log. It does not happen in a production build.

## Required before the presentation

1. Decide whether FastAPI should serve the built frontend (one command and one address for the demo, no Vite).
2. Start the demo with `scripts\start.ps1 -ApiPort 8010 -WebPort 5174`, or close the other app on port 8000.
3. Open the app once before presenting so the first load is warm.
4. A short pass with Narrator and with a touchscreen, if one will be used.


## Follow-up (2026-12-11)
FastAPI now serves the built frontend, so `/` shows the app (`scripts/demo.ps1`). Approved by the owner.
