# Decisions

## 2026-12-11: Owner's answers to discovery questions
| # | Decision | Notes |
|---|---|---|
| D1 | v2 U-Net results are the headline; v1 rules shown as a comparison layer | Every number tagged with its method. |
| D2 | Re-download v2 city scenes (free, ~860 MB) | Keep only per-lake windows + class maps for 16 lakes. |
| D3 | React + TypeScript (Vite) + React Three Fiber + GSAP front end; FastAPI + SQLite backend | Schema stays PostGIS-compatible. |
| D4 | Demo runs offline on the owner's laptop | Base map = real Sentinel-2 overview; no tile server. Hosting optional later. |
| D5 | **Full user accounts + uploads** (owner chose this over the single-admin default) | Needs: hashed passwords (argon2), roles (admin / analyst / viewer), session or JWT auth, CSRF-safe forms, upload allow-list (GeoJSON outlines, GeoTIFF/NPZ scenes), size limits, validation, no execution of uploaded content, audit log. Uploaded data is tagged "user-supplied" and kept apart from the verified dataset. |
| D6 | Owner will hand-trace 10–15 lake images | In-app tracing page; then true IoU / precision / recall / F1 for rules, GBM, U-Net; Random Forest only if fairly evaluated. |
| D7 | Reports: backend-generated PDF (per lake + city) + CSV + GeoJSON | Values come from the DB only. |
| D8 | Full scope, all 11 pages, premium 3D, no unnecessary quality cuts | Laptop: HP OMEN 15, Ryzen 7 260, RTX 5050 8 GB, 24 GB DDR5, 1 TB SSD. GPU can also train/run U-Net locally (needs a PyTorch build with CUDA 12.8+ for RTX 50-series). Keep a lite mode for other machines. |

D9 (2026-12-11): Presentation in 1–2 weeks. Scope ordered into milestones A/B/C (DEVELOPMENT_PLAN.md); each ends demo-ready.

## 2026-12-11: Phase 1
- D10: Python **3.12** venv via uv (3.14 lacks wheels for rasterio/torch). One `.venv` at the root for backend + pipeline.
- D11: Versions installed: FastAPI 0.167, rasterio 1.5.2, Vite 8.4, React 19.3, three 0.187, @react-three/fiber 9.8, drei 10.7, gsap 3.15, react-router-dom 7.18. Context7 is not authorised in this session, so library docs will be checked on the official sites when APIs are used.
- D12: Fetch scripts copied from `_source/lake-watch/real_data/` to `pipeline/` unchanged; they write to `data/big/`.

## 2026-12-11: Phases 2–5
- D13: Globe textures are NASA Blue Marble (Feb 2004, 4096×2048) and Black Marble 2016, self-hosted in
  frontend/public/earth/ for offline demos (sources in SOURCES.md). Public domain, credited.
- D14: Natural Earth India (India point-of-view) outline deferred: the only reachable file is 13 MB, larger than
  first stated. Waiting on the owner.
- D15: U-Net inference for the export runs on the GPU (cu128); probabilities are rounded through float16 as the
  original run did, which is why results match the supplied CSVs.
- D16: Headline alert counts use U-Net (v2) only; v1 rules alerts are shown as a separate comparison figure.
- D17: Custom ShaderMaterials include three.js `common` + `logdepthbuf` chunks because the canvas uses a
  logarithmic depth buffer (needed for the 26,000 km → 34 km flight).

## 2026-12-11: Phase 6
- D18: Selected lake is a URL query parameter (?lake=), not app state, so it survives navigation and reloads and
  a view can be shared as a link.
- D19: Lake picking converts the click to UTM and runs point-in-polygon on the OSM outline, instead of raycasting
  the thin outline lines (hard to hit) or adding invisible meshes.
- D20: Views fit the free screen area and shift the projection centre with camera.setViewOffset, so panels never
  hide the selected lake; on phones the page panel is capped at 40vh to leave a map strip.
- D21: Frontend unit tests use Node's built-in test runner (node:test, Node 24 strips TS types) to avoid adding
  Vitest. Files imported by tests use explicit `.ts` import paths.
- D22: Browser tests use Playwright with @axe-core/playwright (dev dependencies only), run against the Edge already
  installed (channel msedge, no browser download), on their own ports (:8010 API, :5174 web). Chosen because
  the supplement requires automated accessibility and layout checks, which node:test cannot do.
- D23: Large views use the native <dialog> with showModal (inert background, Esc, focus return built in) plus
  explicit Tab cycling, instead of a modal library.
- D24: Reduced motion follows the OS setting unless the in-app switch overrides it (stored in localStorage);
  map actions that need a mouse have button equivalents through a small event channel (lib/mapCommands.ts).
- D25: Routes for data pages always exist and show a loading panel until the year list arrives, so deep links
  never redirect.
- D26: People's data (accounts, sessions, audit, alert reviews, uploads, traces) lives in `data/state.db`, apart
  from `data/app.db`, because `pipeline/build_db.py` deletes and rebuilds app.db. The API attaches state.db
  read-only as `st` on the data connection so alert status and counts include reviews in one SQL query.
- D27: Sessions: random token (`secrets.token_urlsafe(32)`), only its SHA-256 stored; HttpOnly SameSite=Strict
  cookie, 8 h; argon2id passwords (argon2-cffi); every change needs the header `X-Requested-With: lakes-app`
  (CSRF: a cross-site form cannot set it). `secure=False` because the demo is http on localhost.
- D28: Alert reviews are keyed by (lake_id, year, method, kind), not alert_id, which a rebuild renumbers.
- D29: Reports use matplotlib PdfPages (already installed) instead of a new PDF library. CSV cells that begin
  with = + - @ are prefixed with ' so spreadsheets do not run them as formulas.
- D30: FastAPI serves `frontend/dist` (one address for the demo, `scripts/demo.ps1`); `/api/*` 404s stay JSON
  and paths outside dist are refused.
- D31: Uploads accept GeoJSON outlines only (one Polygon/MultiPolygon, ≤1 MB, inside the study area, ≤1,000 ha,
  valid geometry), parsed as JSON and stored in state.db, never as files. GeoTIFF/NPZ scene uploads were cut
  (the plan's first item to cut): they would need a raster reader on untrusted files.
- D32: Ground truth scores water vs not-water on the 10 m grid of each lake window. Rules are the v1 rules applied
  to the same v2 scene (`pipeline/export_rules_masks.py`), so both methods are judged on identical pixels.
  Totals pool pixels across traces. The models' answers are hidden while tracing. GBM is not scored: its only
  copy is a pickle (`gbm.joblib`), which project rules forbid loading.
- D33: Intro boundaries (A1) come from Natural Earth's India point-of-view edition plus its state layer. The
  parts of India's official outline that the state layer leaves out are assigned to Jammu and Kashmir and
  Ladakh as on India's official map. The Bengaluru boundary is OSM relation 7902476. All of it is built
  offline into one 215 KB file by `pipeline/build_boundaries.py`, with a small built-in shapefile reader
  (`pipeline/shapefile_lite.py`) instead of a GIS dependency.
- D34: Boundaries are drawn on the R3F globe as screen-space-width lines (drei Line, one draw call per layer)
  and fade by camera altitude (`three/altitudeFade.ts`), so the same layers serve both the flight and Replay.
  A flight that plays to the end lands on the linked lake, else Bellandur; Skip does not choose a lake.
- D35: The built app page is sent with `Cache-Control: no-cache`; content-hashed `assets/` files are sent as
  immutable. Without this, a browser kept showing the old app after a rebuild (found while testing A1).
- D36: After the opening flight, the map is a MapLibre GL 6.22 street map (A2), replacing the flat R3F
  plate (`CityMap.tsx`, archived in `archive/a2-retired-2026-12-11/`; approved by the owner). The globe
  remains for the flight only. Over the flight's last 20 % the street map copies the 3D camera every frame
  (`lib/mapView.ts` converts distance to zoom for the same ground scale) and fades in, so there is no jump.
- D37: Offline basemap: a 45.9 MB extract of the Protomaps OSM build of 2026-12-11 (India z0–6, Karnataka
  z7–10, Bengaluru city box z11–15), cut by `frontend/scripts/extract-basemap.ts` with the `pmtiles` library
  and a small in-repo PMTiles v3 writer (`scripts/pmtilesWriter.ts`, tested against the official reader).
  No Go binary was run. Glyphs (OFL) and icons (MIT-derived) are bundled. No runtime network request.
- D38: OpenStreetMap's own country borders are hidden on the map; India's borders and states come from the
  Natural Earth India-edition file used in A1, so the map follows India's official outline.
- D39: The year's Sentinel-2 image and the U-Net class colours are image layers placed by their exact UTM
  corners (`lib/utm.ts`, matched to pyproj to 1e-7°), above road lines and under labels and lake outlines.
  The class PNG is coloured in the browser; clouds and gaps stay transparent.
- D40: The map canvas is hidden from assistive tech and not focusable; the lake list and the Zoom / Re-centre
  buttons stay the accessible controls. The OSM credit sits in the legend so it is always visible.
- D41: The offline health test no longer uses Playwright's `networkidle`. Chromium never reports MapLibre's
  module worker script as finished, so `networkidle` could hang. `trackNetwork` in `e2e/helpers.ts` waits for
  500 ms with no request in flight, skipping only that worker script. Map tile reads that MapLibre cancels
  when the camera moves are accepted; every other failed request still fails the test.
- D42: B1 rain forecasts come from Open-Meteo (free, no key, CC BY 4.0), fetched by the backend only, on an analyst's
  request, and cached in `data/derived/weather_forecast.json`. Readers always get the cache, so the app stays offline;
  a forecast older than 3 hours is labelled a saved copy. Refreshes under 10 minutes apart reuse the cache (fair use).
- D43: Rain advisories name only IMD's heavy, very heavy and extremely heavy bands (IMD SOP 2021). No flood-risk level
  is computed: the project has no current lake levels or drainage data, so a per-lake flood claim would be invented.
  Official warnings are never generated, only linked (IMD Bengaluru, KSNDMC, KSDMA).
- D44: Rain is its own page (`/rain`), separate from the satellite Alerts, so forecasts and observed changes never mix.
- D45: B2 SMS is demo only. Contacts accept only `+91 00000 0000N` (an Indian mobile never starts with 0), enforced
  by the API and a database CHECK. There is no SMS provider; `SmsProvider` is an empty interface, and connecting a
  real one needs the owner's approval (cost, real people). Delivery is simulated from message age, not stored.
- D46: The panel column ends above the map legend (its height measured with a ResizeObserver into `--legend-h`), and
  a panel taller than that scrolls. Before this the legend could cover and block a panel's last controls.
- D47: The Trace page loads a saved trace only when the trace list includes it (no 404 probes), and a failed load
  is shown to the user instead of being ignored.
- D48: C performance: the intro's pauses are first-run shader compiles (MapLibre at the hand-off, the globe at the
  start), which the browser caches. Handled by a warm-up run and the High-performance GPU setting for Edge, not by
  changing the intro a week before the presentation.
- D49: Session cookie is Secure only when `LAKES_SECURE_COOKIE=1` (hosted over HTTPS); the offline demo stays on
  http://localhost, where a Secure cookie would never be sent back.
- D50: Deployment is a single Docker image built locally with the derived data baked in (no raw scenes, model or
  `_source`). The laptop stays the presentation target; hosting is optional and needs the owner's approval.
- D51: Large files stay out of git (and out of Git LFS): raw scenes are re-downloadable, `data/web` and `app.db`
  are rebuildable by the pipeline, and `_source` is the supplied original. Backup is the full-folder USB copy.
- D52: Real alerts go to Telegram, not SMS: free, no DLT registration, no phone number stored. The bot token is
  typed hidden into `app.manage telegram-setup` and kept in git-ignored `data/telegram.json` (not in the Docker
  image); errors are scrubbed of it and httpx request logging is silenced, since the token is in every URL. Sending
  is manual (analyst), one message per 1.5 s (Telegram FAQ), audited. The SMS demo is unchanged.
- D53: Weather now comes from the same Open-Meteo request as the rain forecast (`current=`), saved with it, and is
  called "now" only within 60 minutes of fetching; after that it is "at <time>, saved, not current". It is shown per
  lake (Rain page table, 3D-map lake panel) rather than at any clicked point: the map is hidden from assistive tech, the
  lakes are what the app is about, and it keeps the app offline-first (no request per click). No API key, no new
  dependency; the brief's Leaflet and OpenWeatherMap tiles were not adopted (MapLibre already in use; OWM needs a key
  that would be visible in tile URLs).
- D54: Cyclones come from GDACS (UN and European Commission), free and keyless; NOAA's NHC feed was checked and covers
  only the Atlantic and Pacific. GDACS states no licence or attribution wording; its site says its data is openly
  accessible and can be integrated into other websites, and its terms say alerts are automatic and not for decisions
  without confirmation. So: GDACS is credited, its terms are quoted on the page, its alert level and wind text are
  shown word for word (its wind text is sometimes inconsistent with its storm category, so it is never reinterpreted),
  IMD's RSMC New Delhi is linked as the official source, and the only number the app adds is the closest distance of
  the track to the lakes. Checked by an analyst like the forecast; tracks drawn on the map, the list is in the panel.
- D55: Rain radar and cloud map layers (step 3) use two free, keyless sources instead of OpenWeatherMap (which needs
  a key that would show in tile URLs): RainViewer radar (free tier "for personal and educational use", attribution
  required, documented maximum zoom 7, no posted rate limit) and NASA GIBS Himawari infrared clouds (no key, "Fees:
  none", acknowledgement requested; maximum zoom 6). Because RainViewer's terms do not allow copying its content and
  say nothing about storing tiles, nothing is saved or proxied: the viewer's browser loads the pictures directly, only
  after a layer is switched on (off by default, so the offline demo makes no outside requests). Each layer shows its
  picture time and age, is marked "(old)" past 30 min (radar) or 90 min (clouds), reloads every 10 minutes, and on any
  failure shows no picture and says why; it never falls back to an older one. GIBS lists a time before all its tiles
  exist (seen live: 404 tiles east of Bengaluru for the newest time), so a time is used only when an India tile and
  the four tiles round the city all exist. The radar colour key is RainViewer's published table for scheme 2; the
  cloud key is described in words, not numbers, because GIBS's capabilities do not link a colour map for this layer.
  IMERG satellite rain was considered and dropped: GIBS serves it only in EPSG:4326, which MapLibre cannot draw.
  If the app is ever hosted for city teams, RainViewer's "educational use" limit needs their written permission.
- D56: Six React Bits components (reactbits.dev, by David Haz; MIT + Commons Clause, which allows use in this
  project but not selling the components themselves) were added on the owner's request, each where it does a real
  job, converted to TypeScript in `frontend/src/components/bits/` with a credit line: Crosshair over the 3D map only
  (snaps to lake labels), ShapeGrid as a faint hexagon grid behind the Overview figures, RubberSegment as the Alerts
  "Method" switch, JellyRadio as the Time-lapse "Speed" switch, ScrubField as the map's "Zoom" field (replaces the
  Zoom in / Zoom out buttons: drag, type a level, or arrow keys, 8–16; the map reports its zoom back after any zoom),
  and InfiniteMenu as a sphere of each lake's newest real Sentinel-2 picture on the 3D map panel (picked from the
  lake's U-Net scenes; a lake with none is left out; the plain lake list stays for keyboard and screen readers).
  New dependency: `motion` 15.0.2 (MIT, exact version, 0 audit findings), needed by RubberSegment, JellyRadio and
  ScrubField. `@hugeicons/*` was not added: the few icons are inline SVG. Every component respects reduced motion
  (static grid, no autoplay, no swell) and the project's colour tokens replace the library's defaults. Not placed
  yet, waiting on the owner: BranchedMenu, FlipCard, CardSwap, GooeyNav (MagicBento and
  BorderGlow placed later, D58 and D59). Unused copies would be dead code, and some defaults conflict with project rules (CardSwap loads Unsplash
  pictures, which breaks offline use; MagicBento's sample cards show made-up figures; BranchedMenu would replace the
  main navigation; GooeyNav and InfiniteMenu each add a WebGL context to a laptop already drawing the 3D map).
- D57: Two more React Bits components, on the owner's yes. SwipeRow wraps each alert: swiping it left (or focusing
  "Hide options" and pressing ←, then Hide) hides it on the Alerts page until you leave the page or press "Show
  hidden alerts". Hiding never changes, reviews or closes an alert, and the count says how many are hidden. Changed
  from the published component: a press that starts on a button, link or form field in the row goes to that
  control instead of starting a drag (alerts hold real review controls); the row takes its content's height; the
  Hide colour is neutral grey, not the map's "dry ground" orange. RefineFrame shows the Time-lapse lake picture
  sharpening from coarse pixels once it has loaded, labelled Loading / Loaded / Could not load (not the library's
  "Generating", since nothing is generated). Its box keeps each lake's own picture shape (sizes differ by lake,
  174×234 to 918×496), learnt from the first picture. Changed from the published component: an `alt` prop names the
  picture; only a failure is announced to screen readers; its animation handle is reset on unmount, without which
  React's development double-mount left the picture blank (found in the browser).
- D58: MagicBento (React Bits) as "Explore" cards at the foot of the Overview page, on the owner's request: five
  real links (Alerts, 3D map, Time-lapse, Satellite images, Rain), each with a figure taken from /api/overview or
  /api/city (leads to check and the lakes they are on, lakes tracked, dry seasons, scenes) and the real Sentinel-2
  city picture the map already loads. The library's built-in sample cards and artwork were not copied: they show
  made-up figures ("$48.2k", "+18%"), invented people and other companies' logos, which this project must not show;
  their CSS and replay code went with them. Plain clicks stay in the app (router navigation, query kept); Ctrl,
  Shift or middle clicks open the link normally. Project colours and type replace the library's; with reduced motion
  there is no entrance, click ring, tilt or specks (the cursor light stays, as it does not move anything).
- D59: BorderGlow (React Bits) around each Overview Explore card, on the owner's request: the edge nearest the
  pointer lights in the project's cyan, water blue and vegetation green. MagicBento cards clip anything outside
  them, so BorderGlow wraps each card from outside through a small `wrapCard` option added to our MagicBento copy,
  and MagicBento's own edge glow is turned off on these cards so there is one edge effect, not two (its soft
  cursor light inside the card stays). Two layout changes from the published CSS, both in app.css: the card sits
  1px inside BorderGlow so its coloured ring shows, and the glow layer is drawn above the card (it never takes
  clicks). The keyboard focus ring on the cards is kept. No intro sweep (`animated` off), so nothing moves unless
  the pointer is near a card.
- D60: Glass "command centre" restyle of three areas the owner marked (sidebar, year timeline, Reports
  "Download the results"), following the owner's reference image; nothing else changed (no rename, no top menu,
  no decorative globe or satellite). Choices the owner made:
  - CSS 3D, not WebGL, for the floating PDF on Reports: layered pages, an orbit ring with a moving light, pages
    fan out on hover. A second WebGL canvas would compete with the 3D map on the same GPU; CSS keeps it cheap and
    works without WebGL.
  - Lucide icons on every sidebar page (lucide-react 1.90.0, ISC, pinned; only used icons are bundled), and on
    Alerts a red badge with the real count of alerts still to check: `alerts_needing_check` from /api/overview,
    fetched again whenever a review is saved (`notifyAlertsChanged` in lib/alertCount.ts), hidden at zero or on
    error, never a fixed number. Screen readers hear "Alerts, N to check".
  - A slight fixed 3D turn of the sidebar (3 degrees) plus a spring lean toward the pointer (at most 2.4
    degrees), written to CSS variables; flat with reduced motion and on phones.
  - On phones (760 px and below) the page list is a pull-out drawer from a Menu button: Escape, a tap outside or
    picking a page closes it; the page behind is inert and does not scroll; focus moves into the drawer and back
    to the Menu button.
  Also: a lit marker and a lit year pill slide to the current page and year (positions from offsetTop/offsetLeft,
  so the 3D turn does not skew them); the years scroll sideways on narrow screens with the chosen year kept in
  view; the year pill is a plain colour so text contrast stays measurable. Routes, labels, year filtering, the
  lake list and the real PDF links (/api/reports/lake/{id}.pdf) are unchanged. The Reports panel is 34rem wide
  (was 30rem) so its heading fits beside the PDF; the map stays visible.

- D61: "Bengaluru Lake Intelligence" dashboard and the opening film (owner's master prompts of 2026-12-12).
  - Opening film: the owner's Earth-and-satellite video replaces the 3D globe flight behind the existing intro
    captions, title, Skip button and progress bar (unchanged). The supplied file had a semi-transparent white
    four-point sparkle in the bottom-right corner in every frame. A separate copy removes it by reversing that
    constant overlay (its opacity, at most 33 %, measured over the black space of the first second; strength fitted
    per frame) and repairing a 2–3 px edge band from its surroundings; only an 80 × 76 px box changes, picture,
    timing and sound are otherwise untouched. The original file in Downloads was not modified. Served as WebM
    (VP9 + Opus, 3.3 MB) with the MP4 (H.264 + AAC, 5 MB) as fallback; 848 × 478, 24 fps, 10 s, as supplied (it is
    not 4K: upscaling would add size, not detail). Plays with sound when the browser allows, otherwise muted with a
    sound button; fades and zooms out into the dashboard (0.7 s) at the end or on Skip; once per browser session,
    Replay in the profile menu; reduced motion never plays it. If the film cannot play, the globe flight runs.
  - Year selector: one cyan line with a dot per observed year and the chosen year large above it (reference
    image). Only years with a city image (2017–2025); the project makes no projections, so no future years.
  - Shell: sidebar with the logo, nine main entries (Home, Overview, Lake explorer, 3D map, Weather, Alerts,
    Rainfall, Reports, Settings) and the other eight pages under a collapsible More; nothing removed or renamed.
    Weather and Rainfall are two parts of the Rain page (#weather). Bengaluru skyline line art (Vidhana Soudha,
    SVG) at the foot. Header with title, LIVE MONITOR / OFFLINE, alerts bell and a profile menu that now holds
    sign in/out, Reduce motion and Replay intro. The 3D tilt, pointer lean and sliding marker of D60 are dropped:
    the approved design is flat.
  - LIVE MONITOR only while the browser is online and the saved weather was fetched within 15 minutes;
    otherwise grey OFFLINE with the reason. Saved or demo data is never called live.
  - Map: still one MapLibre canvas, drawn once, clipped (clip-path) to the frame of the page on screen; camera
    padding comes from the frame (framePadding) so lakes are never framed under a panel. Frame controls: place
    and coordinates, 2D / 3D, layers, zoom, re-centre, scale bar. Lake outlines glow cyan.
  - Home (new route, opened after the intro): four cards (lake status from open leads, mapped area, open water and
    vegetation for the chosen year from /history) and three panels (the year's Sentinel-2 picture with date,
    source, 10 m resolution and cloud; rain forecast; alerts to check, as leads). The backend saves a 3-day
    forecast (FORECAST_DAYS = 3), so the rain chart shows 3 real days, not 7; the backend was not changed.
  - Colour lock: navy, glass and cyan everywhere; green, yellow and red only for status. Changed: the Alerts badge
    (red to yellow, since alerts are leads, not critical), the PDF label (red to cyan), the Karnataka map label
    (pink to white), uploaded outlines (pink to light grey, still dashed), GDACS's orange storm level (to the
    warning yellow). Kept on purpose: the land-cover class colours (built-up beige, dry ground orange), because they
    must match the class images and the PDFs; and the rain-radar colour scale, which must match the radar tiles.
- D62: Rain forecast covers 7 days (owner's request, 2026-12-12), Open-Meteo's default range, free and keyless as
  before. Days 4 to 7 are less certain; the Rain page says so, and advisories stay "what the forecast shows", never
  flood predictions. Supersedes the 3-day note in D61.
- D63: The app opens as film, login page, dashboard (owner's request, 2026-12-21, with the owner's "Orbital sign in"
  design). Everyone now signs in before the dashboard; the address is kept, so deep links open after signing in. The
  gate is in the web app only: the read-only data API still answers without an account, as before, and every change
  still needs the right role on the server. The design's sign-in was a mock (any address was accepted after a timer),
  so it is wired to the real accounts (D26): username and password. Left out because nothing stands behind them:
  Google and Passkey buttons, reset emails. "Keep me signed in" is real: on = the 8-hour session cookie, off = the
  cookie ends with the browser. The design's light palettes stay on the login page only (`login.css`, scoped); the
  dashboard keeps D61. Tailwind was ported to plain CSS; Outfit and DM Sans are bundled (@fontsource) to work offline.
