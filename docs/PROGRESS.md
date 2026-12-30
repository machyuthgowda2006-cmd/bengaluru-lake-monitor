# Progress

## 2026-12-11: Discovery
Done: extracted v2 zip (v1 inside is identical), inspected both SQLite DBs read-only, CSV/JSON results,
npz rasters, GeoJSON, code layout, docs, reference image and video (1 fps contact sheets), MCP list, local toolchain.
Created: docs/ASSET_INVENTORY.md, PROJECT_MEMORY.md, OPEN_QUESTIONS.md, PROGRESS.md, CLAUDE.md.
Not done: unit tests not run; PROJECT_REPORT/VIVA_QA/PRESENTATION_GUIDE read by headings only;
external research not yet verified with sources (context7 and web research pending).
Next: owner answers questions → Phase 1 foundation.

## 2026-12-11: Owner answered Q1–Q8
Recorded in DECISIONS.md (D1–D8). Owner chose full accounts + uploads and full 11-page scope.
Presentation in 1–2 weeks → DEVELOPMENT_PLAN.md written. Waiting for approval to start Phase 1.

## 2026-12-11: Phase 1 Foundation
Done: layout (backend/, frontend/, pipeline/, data/, scripts/), git init (no commits), .gitignore,
Python 3.12 venv, FastAPI skeleton with /api/health + 1 passing test, Vite React TS app with 3D libs,
API proxy, scripts/start.ps1, README. Verified in browser: page loads, API reachable, zero console errors.
Not tested: scripts/start.ps1 itself (servers were started via the preview tool instead).
Running: v2 scene download (data/big, log in data/fetch_log.txt).
Next: Phase 2 data export.

## 2026-12-11: Phase 2 Data
Done: re-downloaded the 18 v2 scenes + WorldCover 2020/2021 (1.50 GB read instead of 20.1 GB, same scenes as
the supplied run). U-Net inference on the RTX 5050 (safe loading, weights_only=True). Exported web imagery
(data/web, ~46 MB), built data/app.db (16 lakes, 24 scenes, 333 observations, 186 yearly rows, 12 alerts, 4 facts).
Verified by pipeline/verify_data.py against the supplied CSVs: v1 rows and alerts exact; v2 scene rows max diff
0.04 ha, yearly max diff 0.03 ha, v2 alerts exact. 5 pipeline tests pass.

## 2026-12-11: Phase 3 Backend (read-only)
Done: FastAPI routers for lakes, alerts, overview/facts/city; /media static files; GET-only CORS.
Overview headline counts use U-Net (v2) alerts only (7); v1 rules alerts (5) are reported separately so the
same events are not counted twice. 10 API tests pass (fixture DB of labelled test-only lakes).

## 2026-12-11: Phase 5 3D frontend (first pass)
Done: NASA Blue Marble / Black Marble globe with day–night shader and atmosphere, Sentinel-2 model on its real
orbit, 14 s flight from 26,000 km to the 10 m city map placed at its true location, pushbroom scan reveal of the
U-Net class map, lake outlines, year bar, Overview page, real loading progress, WebGL fallback.
Fixed during browser check: custom shaders lacked logarithmic-depth chunks (city map hidden); sun moved so India
is lit; globe dims near the ground; flight now waits for the globe textures.
Verified in the browser at 1440×900: loader → globe → city map → dashboard, no console errors. Mobile layout works.
Not verified: FPS (the preview pane throttles animation, so numbers there are meaningless; measure on the laptop).
Known issue: on narrow portrait screens the camera is too close to the map; fix with aspect-aware framing in Phase 6.
Not done: Natural Earth India outline (only a 13 MB file is available; owner to decide). Not committed.
Next: Phase 6 lake fly-to, Lake Explorer, overlays, keyboard year slider.

## 2026-12-11: Phase 6 Lake fly-to and Lake explorer
Done:
- 3D map page: lake list with alert counts; click a lake on the map or in the list. Picking tests the click
  point against the real OSM outline (holes handled), so clicking anywhere on the water works.
- Camera flies city → lake → city (distance in log space, orbit paused while flying). Views are framed in the
  screen area not covered by panels (desktop: between rail and panel; phones: strip below the panel), with the
  projection centre shifted there. This also fixes the "too close on portrait screens" issue from Phase 5.
- Fixed: opening the app with the intro already seen left the map invisible (fade never ran). This was the
  black-canvas report from the first browser check.
- Lake explorer: lake picker, U-Net/Rules toggle (Rules only where v1 has data), stats for the chosen year,
  scene dates, photo/classes slider with the OSM outline (class PNGs coloured in the browser from CSS tokens),
  stacked land-cover chart per year (click a bar to change year; hidden table for screen readers), alerts with
  evidence and "needs a ground check" wording.
- Year bar is a radio group: one tab stop, arrow keys / Home / End. Selected lake is kept in the URL (?lake=).
- Tests: frontend picking/geometry 6 (node:test), backend 10, pipeline 5, all pass. `npm run build` passes
  (warning: 672 kB three.js chunk, lazy-loaded; fine offline).
Verified in the browser: 1440×900 and 375×812, no console errors; list pick, map click (Agara), Bellandur fly-to,
outline alignment with imagery, keyboard year change updates stats, image and map.
Not verified: frame rate (pane throttles animation), real touch gestures (emulation sends mouse events).
Not committed.
Next: Phase 7 remaining pages (Alerts, Satellite images, Historical change, Water & vegetation, Time-lapse, Data & sources).

## Phase 7: remaining pages + UI/UX/accessibility layer (2026-12-11)
- API: GET /api/scenes (scenes with lake counts, cloud, city image links), /api/yearly (all lakes, one year),
  /api/verification (reproduction check). 3 new tests.
- Pages: Alerts (method/confidence filters, evidence, "show on map"), Satellite images (v2 study-area and v1
  lake-window scenes), Historical change (two years side by side, class hectares and change), Water & vegetation
  (per-lake shares for a year), Time-lapse (Play/Pause, speed, never autoplays), Data & sources (sources, test
  metrics from metrics.json, verification, limits). All 9 data pages are live; Reports/Admin wait for Milestone B.
- Season wording corrected: scenes are searched January–April but every image used is from January–March.
- Owner's UI/UX supplement applied: see `docs/UI_UX_ACCESSIBILITY_AND_MOTION_SPEC.md` (skip link, h1, Reduce
  motion switch, Zoom/Re-centre buttons, "View larger" dialog with focus trap, loading/error text, control states,
  transform/opacity-only motion, focusable scrollable tables).
- Fixed: deep links to /lakes etc. redirected to Overview while data loaded; hidden chart table widened the panel
  at 320 px; two buttons whose spoken name differed from their text.
- Tests: browser 52 (Playwright + axe: layout at 320/768/1440 on 9 pages, WCAG A/AA on 9 pages × 2 sizes,
  keyboard, motion), frontend unit 6, backend 13, pipeline 5, all pass. Build passes (same 3D chunk warning).
Verified in the browser: Lake explorer, dialog, Sources figures at 1440×900; Time-lapse at 375×812; no console errors.
Not verified: screen readers (NVDA/Narrator), real touch, frame rate, text contrast over the moving map.
Note: port 8000 on this laptop is used by another app, so the preview used :8010/:5174 (`lakes-api-8010`,
`lakes-web-5174` in .claude/launch.json; original backed up as launch.json.bak).
Not committed.

## Review of Phase 7 before Milestone B (2026-12-11)
Full report: `docs/REVIEW_PHASE7.md`. Fixed:
- `start.ps1` assumed port 8000, which another app on this laptop uses (it now takes -ApiPort/-WebPort and stops
  if a port is busy);
- button radio groups had no arrow keys;
- misleading green/red change colours;
- "[object Object]" error text;
- colour transitions;
- first download 692 → 308 kB (lazy loader);
- wording;
- API spec missing 3 endpoints.

Browser tests 90, all passing. Waiting for the owner's decision: FastAPI serving the built frontend for the demo
(planned in ARCHITECTURE.md, not yet done). Milestone B not started. Not committed.

## Milestone B (2026-12-11)
Done, nothing committed:
- Built frontend served by FastAPI; `scripts/demo.ps1` (one port).
- Accounts: register/sign in/out, roles viewer < analyst < admin, Admin page (roles, disable, audit log).
  First admin: `python -m app.manage create-user <name> --role admin` (in `backend/`).
- Alert review: analysts confirm / dismiss / reopen with a note and optional evidence; counts and filters follow.
- Reports page: lake PDF, city PDF, yearly CSV (both methods), alerts CSV with reviews, lake outlines GeoJSON.
- Uploads (on Admin & settings): validated GeoJSON outlines, user-supplied, dashed pink on the 3D map.
- Ground truth page (`/trace`): paint / erase / fill shape, undo; accuracy (IoU, precision, recall, F1) for
  U-Net and rules from saved traces. **No traces yet, so no accuracy figures yet**: the owner traces 10–15.
- New dependencies: argon2-cffi, python-multipart (backend).

Tests: backend 40, frontend unit 9, browser 97 (dev) and 97 (production build), all passing.
Not done: GBM scoring (needs the owner's decision), GeoTIFF/NPZ uploads (cut), map/rain add-on (questions open).

## Add-on A1: geographic intro (2026-12-11)
India state boundaries, the Karnataka highlight and the Bengaluru boundary in the opening flight, which now
lands on a lake. Also added: Replay intro, and a static fallback if the 3D view crashes. Fixed: the built app
could stay stale after a rebuild (cache headers). Downloads, approved by the owner: Natural Earth (2 zips, deleted
after the build) and the OSM Bengaluru boundary. Next: A2 (MapLibre grounded map).

## Add-on A2: offline street map (2026-12-11)
MapLibre street map after the intro, with the satellite image, class colours, lakes, uploads, India's official
boundaries and 3D buildings, all offline. Seamless hand-off from the globe. Plate retired (archived).
Also fixed: the loading screen got stuck when a page opened straight on the map. Next: B1 rain advisories.
A2 checks (2026-12-11): fixed the health test hang (D41) and a real bug it had hidden: the map downloaded
the latest satellite image twice on every open. Browser suite 99/99 in dev and 99/99 on the production build;
unit tests 9/9; type check clean.

## Add-on B1: rain forecast (2026-12-11)
Rain page with per-lake 3-day forecast, LAST UPDATED, heavy-rain advisories in IMD terms, official links. One real
fetch verified (16 lakes, no rain forecast). Tests: backend 62, frontend unit 13, browser 111 (dev) / 111 (production;
one load timeout on /satellite passed on rerun 40/40). Next: B2 SMS demo (mock only).

## Add-on B2: SMS Alert Centre, demo mode (2026-12-11)
`/sms` page: demo contacts (fake +91 00000 0000N numbers only), message previews for alert leads and rain
advisories, Send Test with simulated delivery, message history, clear demo history. Nothing is ever sent.
Also fixed the map legend covering the bottom of panels (layout test now checks overlap) and made the Overview panel
keyboard-scrollable. Tests: backend 88, frontend unit 13, browser 121/121 on the production build (dev: 120 + the one
accessibility failure, fixed and rerun). Known limit: below the supported 720 × 450 size (e.g. 400 × 300) the year
bar leaves no room for a panel. Next: C, full offline, accessibility and performance check on the RTX 5050 laptop.

## Add-on C: offline, accessibility and performance check (2026-12-11)
Offline run of the presentation launcher: no outside connections. axe and offline checks extended to 4 more pages;
new no-WebGL fallback test; Trace page 404 probe fixed (with test). Intro on the RTX 5050: 129–170 fps average, short
pauses at the start and the street-map hand-off from shader compiles, mostly gone once cached; Edge defaults to the
integrated GPU (100 fps), so set it to High performance. Tests: backend 88, unit 13, browser 134/134 (production
build), lint 0 errors (24 warnings, unchanged). Presentation-day checklist in the addendum. All add-ons done.

## Completion pass (2026-12-11)
Audit found the system complete; gaps closed: a real model test (`pipeline/tests/test_model_inference.py`: the U-Net
loads with the safe loader and reproduces the stored class maps and hectares, 100 % / 0.00 ha for all 16 lakes on one
scene, CUDA), a check that no code unpickles files, a Secure-cookie switch for HTTPS hosting (with test), a Dockerfile
and `docs/DEPLOYMENT.md` (container not yet built: Docker Desktop was off), `.bak` files ignored, README rewritten
(problem, objectives, model metrics, limitations). Tests: backend 89, pipeline 10, unit 13, browser 134/134
(production build), data verification passed, type check clean, lint 0 errors (24 warnings, unchanged).
Waiting on the owner: an admin account, ground-truth traces, starting Docker Desktop, any hosting.

## Telegram alerts (2026-12-11)
Real alerts to the owner's own Telegram chat (free Bot API, no phone number, no DLT). New page `/telegram` (analysts):
status, test message, preview then send an alert lead or rain advisory, sent history. Setup on the laptop:
`python -m app.manage telegram-setup` (token typed hidden, saved to git-ignored `data/telegram.json`). Token kept out
of responses, errors, audit and logs (tested); test servers never read the real settings. Not yet tried against
real Telegram: needs the owner's bot token. Tests: backend 105, unit 13, browser 145/145 (production build), lint
0 errors (24 warnings, unchanged).

## Weather now and cyclones (2026-12-11)
Steps 1 and 2 of the weather and cyclone plan. Weather now: current conditions per lake from the same Open-Meteo
request as the forecast, on the Rain page and in the 3D map's lake panel, "now" only for 60 minutes. Cyclones: GDACS
storms in the North Indian Ocean with tracks, on the map ("Show cyclones") and listed on the Rain page with GDACS's
terms and IMD RSMC's link. Checked live once: 16 lakes' conditions; 3 recent storms (MURASU-26, ARNAB-26, ONE-26),
none active, closest track about 380 km from the lakes. Saved caches are git-ignored. Not done: rain or cloud map
tiles (step 3, needs a decision on a key).

## Rain radar and cloud layers (2026-12-12)
Step 3 of the weather and cyclone plan, with no key: live rain radar (RainViewer) and infrared clouds (NASA GIBS,
Himawari) as map layers, switched on in the 3D map panel; off by default, loaded straight by the browser, never
saved. Each shows its picture time and age, a colour key or plain description, and the source's credit; offline it
says it needs internet. Checked live once: radar picture 7 min old, cloud picture 48 min old, all tiles found,
storm clouds over the Bay of Bengal and Arabian Sea, clear over Bengaluru. Found and fixed live: GIBS's newest time
had missing tiles near the city, so a time is now used only when the city's tiles all exist (D55). Tests: unit 20,
browser 156/156 (production build), lint 0 errors (24 warnings, unchanged). Backend unchanged (124 tests, not rerun).

## React Bits components (2026-12-12)
Six React Bits components placed (D56): Crosshair on the 3D map, ShapeGrid behind the Overview figures, RubberSegment
(Alerts Method), JellyRadio (Time-lapse Speed), ScrubField (map Zoom, replacing the two zoom buttons) and InfiniteMenu
(sphere of each lake's newest real Sentinel-2 picture, 16 lakes, click to fly there). Added `motion` 15.0.2. Checked
in the browser: zoom field moves the map (9.5 → 10.5 with Shift+↑), picture click selects the lake, both switches
keep one Tab stop with arrow keys, no console errors. Found and fixed: the Speed switch stuck 2 px out of the panel at
320 px wide. Tests: unit 23 (3 new, newest-picture choice), browser 156/156 (production build; 2 zoom tests rewritten
for the new field), lint 0 errors (24 warnings, unchanged).
Then SwipeRow on the alerts (hide while working through the list, never changes an alert) and RefineFrame on the
Time-lapse lake picture (D57). Checked in the browser: short drag opens Hide, long swipe hides, the alert's own
buttons still work, count shows "N hidden for now"; picture sharpens with motion on and shows at once with reduced
motion. Found and fixed: RefineFrame stayed blank after React's development double-mount. Tests: browser 157 passed
in the full run plus the new picture test after fixing its address (2 new tests), unit 23, lint 0 errors (24
warnings, unchanged). Not placed, waiting on the owner: BranchedMenu, FlipCard, CardSwap, BorderGlow, GooeyNav,
MagicBento.

## Overview explore cards (2026-12-12)
MagicBento (React Bits) added to the Overview page as five "Explore" links with real figures only (D58): 7 leads to
check on Bellandur, Doddanekundi, Hoodi and Varthur; 16 lakes on the map over the 2025-02-16 Sentinel-2 picture; 9
dry seasons; 18 scenes; rain radar. The library's sample cards (made-up figures, people and logos) were not copied.
Checked in the browser: figures match the page, cursor glow works, a click opens the page without reloading. Tests:
browser 159/159 (production build, 1 new), unit 23, lint 0 errors (24 warnings, unchanged). A React Bits Pro
component (`@reactbits-pro/features-19`) was not added: it needs a paid licence and a shadcn/Tailwind setup this
project does not use; the owner chose to skip it.

## BorderGlow on the Overview cards (2026-12-12)
BorderGlow (React Bits) wraps each Overview Explore card (D59): the edge nearest the pointer lights cyan, blue and
green; MagicBento's own edge glow is off on these cards. Checked in the browser: glow follows the pointer, a click at
the glowing edge still opens the page, keyboard focus ring kept, no console errors. Also found: an "Alerts not
available: HTTP 502" report was the web dev server running without the API server (stopped for a test run);
starting the API fixed it, no code change. Tests: browser 159/159 (production build), unit 23, lint 0 errors (24
warnings, unchanged).

## Dashboard redesign, year timeline and opening film (2026-12-12)
Includes the earlier glass restyle of the sidebar, year bar and Reports console (D60), and the new
"Bengaluru Lake Intelligence" dashboard, one-line year timeline and opening film (D61). New Home page after the intro;
sidebar with nine entries and More (8 pages), skyline line art; header with LIVE / OFFLINE, alerts bell and profile
menu; one map clipped to a frame with place, 2D / 3D, layers, zoom, re-centre and scale; four cards and three panels
from the API; navy-and-cyan palette on all pages. The supplied video's corner sparkle was removed in a separate copy
(original untouched) and served as WebM with an MP4 fallback.
Found and fixed while testing: the profile menu opened behind the page area (could not be clicked); invisible panels
took clicks during the intro and blocked Skip; the phone header covered the Menu button; Weather and Rainfall were
both marked as the current page; the phone drawer stopped 12 px short of the edge; the 3D map page's picture sphere
drew an empty canvas without WebGL; the Alerts badge's spoken name did not contain its visible text (axe).
Checked in the browser at 1440 × 900 and 375 × 812: no sideways overflow, film plays with sound and fades into the
dashboard, Weather opens "Weather now". Tests: browser 172/172 (production build; new tests for Home, More, the
timeline, the film and the honest LIVE pill), unit 25 (new: frame padding, scale bar, LIVE rule), lint 0 errors (24
warnings, unchanged).

## Rain forecast: 7 days (2026-12-12)
Owner approved: the backend now asks Open-Meteo for 7 days (FORECAST_DAYS 3 to 7); the Rain page says "next seven
days" and that later days are less certain; heavy-rain advisories now cover all 7 days. The saved forecast keeps its
3 days until an analyst fetches a new one. Tests: backend 125/125 (new: the request asks for 7 days); browser 128/128
for rain, weather, Home, layout and accessibility (production build).

## Opening film: second clean-up pass (2026-12-13)
The faint trace left by the first pass over calm water (a blue-grey diamond with darker specks, visible at 3x zoom,
e.g. at 3.7 s and 5.3 s) is gone. In calm scenes the mark's area is now refilled from its surroundings; in busy scenes
(land, city, cloud) the overlay is still reversed so real detail stays; the two blend by how busy the surroundings
are. Grain inside the mark's area on calm frames: +1.2 before, -0.1 now (original with the mark: +11.1). Only the
80 x 76 px corner box changes; timing and sound are unchanged; the original file in Downloads is untouched. New files:
intro.mp4 5.0 MB, intro.webm 2.9 MB (was 3.3 MB, same measured quality), poster.jpg. Browser tests for the intro, the
no-WebGL fallback, controls and motion: 25/25 (production build).

## Login page between the film and the dashboard (2026-12-21)
The owner's login design is built in (D63): film, login page, dashboard, on the app's real accounts. "Skip to dashboard"
is now "Skip intro". New: `SignInPage.tsx` rewritten, `SatellitePhoto.tsx`, `lib/loginForm.ts`, `login.css`,
`e2e/login.spec.ts`; "Keep me signed in" on the login API. Tests: unit 27/27; backend 126/126;
browser (production build) 179 of 191 in a full run with 4 browsers at once, and the
other 12 (nearly all timeouts) passed when rerun with 2. Weather fetched again from the command line the same day.
