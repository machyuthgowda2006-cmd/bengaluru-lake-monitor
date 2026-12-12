# Addendum: geographic zoom, grounded map, rain advisories, SMS demo

Status: **approved 2026-12-11. A1, A2, B1, B2 and C done** (globe intro; offline street map; rain forecast page; SMS demo centre; offline, accessibility and performance check). Owner's answers
(2026-12-11): MapLibre + offline OSM extract; intro auto-plays once per session with Skip and Replay;
Open-Meteo for rain; SMS in demo mode only. This add-on does not change the measured results, the models, the
database `app.db`, or any completed page.

## 1. What exists today (inspected)
| File | Role now |
|---|---|
| `frontend/src/three/Experience.tsx` (298 lines) | One persistent R3F canvas: GSAP intro flight (orbit → India → Bengaluru, 14 s), then camera rests over the study area; flies to a selected lake; listens to map buttons (`lib/mapCommands.ts`). |
| `three/Earth.tsx` | Textured globe (local NASA day/night images in `public/earth/`), no boundaries or labels. |
| `three/Satellite.tsx` | The orbiting Sentinel-2 model of the opening shot. |
| `three/cameraPath.ts` | Intro poses (lat, lon, altitude, tilt) interpolated in log altitude. |
| `three/CityMap.tsx` | **The flat plate**: the study-area satellite/class image on one plane, lake outlines, uploads, picking. |
| `three/lakeGeometry.ts` | UTM ↔ plane maths, picking. |
| `components/IntroOverlay.tsx` | Intro captions and the "Skip to dashboard" button. |
| `components/MapPage.tsx` | Lake list + Zoom in / Zoom out / Re-centre buttons (send `mapCommands`). |

Offline assets today: the two Earth textures, fonts, the exported lake/city images. No country or state
boundary data and no street map exist in the project.

## 2. Proposed design
**Keep R3F for the cinematic part, hand off to MapLibre for the real map.**
1. Opening (R3F, unchanged look): satellite over Earth → India → Karnataka → Bengaluru. New: real India and
   Karnataka boundaries drawn on the globe as screen-space lines (Line2, constant pixel width, so they stay
   sharp at every zoom) with labels that fade by altitude.
   Storyboard from the owner's reference (2026-12-11), in order:
   1. Satellite + Earth: the satellite orbits with realistic lighting and subtle movement.
   2. India: the camera zooms in; **all state boundaries** appear clearly (thin bright lines, India outline
      stronger).
   3. Karnataka → Bengaluru: Karnataka is **highlighted with a fill** (accent colour, semi-transparent), then
      the Bengaluru boundary is outlined and the camera descends to it.
   4. Lake monitoring: the camera reaches the selected lake (Bellandur by default, or the lake in the link),
      and the dashboard window opens with a smooth slide.
2. At Bengaluru (~30 km altitude) the camera position is converted to a MapLibre view (centre, zoom, pitch,
   bearing) and the two cross-fade. The dashboard then slides/expands in, as now.
3. Explore (MapLibre, pitched 3D view, not a floating plate): offline OSM vector basemap with labels; our
   Sentinel-2 true-colour/class image of the year as a raster layer; the 16 lake outlines, selection, hover and
   uploads (dashed) as GeoJSON layers. Lake picking, fly-to, Zoom/Re-centre buttons and the year bar keep their
   current behaviour.
4. Replay intro: a button in the sidebar. The intro never replays on page changes. Reduced motion skips it.
   If WebGL fails: a static map image with the lake list (fallback).

## 3. Files that would change
New:
- `frontend/src/components/geo/GeoMap.tsx`: MapLibre view, lazy-loaded with the map.
- `frontend/src/lib/mapStyle.ts`: offline style (local PMTiles, glyphs, our layers).
- `frontend/src/three/Boundaries.tsx`: India/Karnataka lines and labels on the globe.
- `frontend/public/map/`: `bengaluru.pmtiles`, `boundaries.geojson`, `glyphs/`, `SOURCES.md` (licences).
- Tests: `frontend/e2e/geo.spec.ts`.

Modified:
- `three/Experience.tsx`: hand-off at Bengaluru; stop drawing the plate after it.
- `three/cameraPath.ts`: add a Karnataka pose.
- `components/IntroOverlay.tsx`: India / Karnataka / Bengaluru captions.
- `components/MapPage.tsx`: its buttons drive MapLibre via the same `mapCommands`.
- `App.tsx`, `Sidebar.tsx`: mount the map; Replay intro.
- `app.css`.
- `e2e/health.spec.ts`: offline check must include the map files.

Retired:
- `three/CityMap.tsx` (the plate). Its picking and outline logic moves to MapLibre layers, and
  `lakeGeometry.ts` keeps its tests. This is the structural change the add-on asks for ("no flat floating
  plate"). It needs the owner's yes.

Untouched: backend measurement code, `app.db`, pipeline, models, all other pages and APIs.

## 4. Rain advisories (backend + one page)
- New backend router `routers/weather.py` with new `state.db` tables `weather_cache` and `official_warnings`.
- Open-Meteo forecast and recent rainfall at each lake's centroid: daily sums and the next 7 days (3 until 2026-12-12).
- Fetched only when someone presses **Refresh weather** (needs internet). The result is cached with the time and
  source, and is shown offline under a **LAST UPDATED** label. Cached weather is never shown as live.
- Three levels, kept apart:
  1. **Heavy-rain advisory**: a forecast above the IMD 24 h categories (heavy 64.5 mm, very heavy 115.6 mm,
     extremely heavy 204.5 mm; to be re-checked against IMD's published table before use).
  2. **Elevated flood-risk watch**: heavy rain forecast after a wet preceding 3 days.
  3. **Official warning**: entered by an admin with a link to the IMD / KSNDMC / KSDMA bulletin. The app does
     not invent or infer official warnings.
- Wording never says that rain means a given lake or area will flood. Each item shows the area, the forecast
  period, the source, the confidence and the update time.
- Open-Meteo data is CC BY 4.0 and the free API is for non-commercial use; attribution is shown.

## 5. SMS Alert Centre (demo mode only)
- New page `/sms`, with **DEMO MODE** shown on every part of it.
- Dummy contacts only. The form accepts only fake numbers of the form `+91 00000 0000N` and refuses real ones,
  so no real number is ever stored.
- Message previews for rain and lake alerts; Send Test, Preview Message, Message History and Clear Demo
  History.
- Delivery is simulated: queued → sent → delivered, or failed.
- A provider interface exists, but no provider is configured or called.

## 6. Approvals needed before building
1. **New dependencies**: `maplibre-gl`, `pmtiles` and `@protomaps/basemaps` (all BSD-licensed, free). They are
   loaded only with the map. Sizes will be checked and reported before installing.
2. **Downloads, each confirmed with name, source and size first**:
   - Natural Earth admin boundaries, public domain, India point-of-view edition, so India's borders follow
     Indian official maps. Trimmed to India and all its states and union territories (needed for storyboard step 2), simplified to a small file.
   - The Bengaluru urban-district boundary from OSM (ODbL).
   - A Bengaluru + Karnataka extract of the Protomaps OSM basemap, cut with a Node script using the `pmtiles`
     library (no unknown binary). Estimated tens of MB at street zoom for Bengaluru, low zoom for Karnataka.
   - Label glyphs (Noto Sans) for offline text.
3. **Network**: the backend calls Open-Meteo only when **Refresh weather** is pressed.
4. **Structural**: MapLibre replaces the R3F plate after the intro (section 3, retired files).

## 7. Order of work (each step tested, offline check included)
A1 boundaries + Karnataka step in the intro → A2 MapLibre grounded map + hand-off → B1 rain advisories →
B2 SMS demo centre → C full offline run, accessibility and performance check on the RTX 5050 laptop.

## A1 result (2026-12-11)
- `frontend/public/map/boundaries.json` (215 KB): India's official outline, all 36 states and union territories,
  Karnataka and the Bengaluru city boundary. Sources and licences are in `frontend/public/map/SOURCES.md`.
- The flight now runs orbit → India (state lines, label) → Karnataka (red fill, label) → Bengaluru (city
  boundary, label) → study area → the linked lake or Bellandur. 16 s, skippable.
- Replay intro button in the sidebar; hidden under reduced motion and while the intro plays.
- If the 3D view crashes while running, the static satellite image is shown (`SceneBoundary`).
- Files: new `three/Boundaries.tsx`, `three/altitudeFade.ts`, `components/SceneBoundary.tsx`,
  `pipeline/build_boundaries.py`, `pipeline/shapefile_lite.py`; changed `three/Experience.tsx`,
  `three/cameraPath.ts`, `components/IntroOverlay.tsx`, `components/Sidebar.tsx`, `App.tsx`, `app.css`,
  `backend/app/main.py` (cache headers).

## A2 result (2026-12-11)
- Offline street map (`components/geo/GeoMap.tsx`, `lib/mapStyle.ts`, `lib/mapView.ts`, `lib/utm.ts`,
  `lib/introCamera.ts`), fed by `public/map/bengaluru.pmtiles`, `glyphs/`, `sprites/`.
- Hand-off: the map follows the globe camera over the flight's last part and fades in; then flies to the lake.
- On the map: the year's Sentinel-2 image and class colours, the 16 lakes (hover, click to select, label),
  dashed uploads, India's official state lines, the city boundary, 3D buildings from zoom 14.
- Retired: `three/CityMap.tsx`, `three/lakeGeometry.ts` and its test (archived, not deleted).
- New dependencies: maplibre-gl 6.22.0, pmtiles 4.5.0, @protomaps/basemaps 5.7.2 (exact versions). The map
  chunk is 319 KB gzipped plus a 525 KB worker, loaded only with the map.

## B1 result (2026-12-11)
- New **Rain** page (`/rain`, `components/pages/RainPage.tsx`, `lib/rain.ts`); backend `app/weather.py` and
  `routers/weather.py`; cache `data/derived/weather_forecast.json`. No new dependency (uses `httpx`).
- Forecast: Open-Meteo `/v1/forecast`, daily `precipitation_sum` and `precipitation_probability_max`, 7 days (3 until 2026-12-12),
  Asia/Kolkata, one request for all 16 lakes. Fetched only when an analyst presses "Fetch new forecast".
- Every view shows LAST UPDATED; over 3 hours old it reads "Saved forecast, not current". Offline the saved copy is shown.
- Heavy-rain advisories use IMD's 24-hour bands from heavy up (64.5 / 115.6 / 204.5 mm; IMD SOP 2021). Light and
  moderate bands were not confirmed from an IMD source, so they are not used.
- Elevated flood risk is deliberately not produced (no current lake levels). Official warnings are links to IMD
  Bengaluru, KSNDMC and KSDMA only.
- Shown with each forecast: area (study area, model grid point per lake), period, source, chance of rain (confidence),
  last update, Open-Meteo CC BY 4.0 credit. No SMS (B2).

## B2 result (2026-12-11)
- New page `/sms` ("SMS demo", `components/pages/SmsPage.tsx`); backend `app/sms.py`, `routers/sms.py`; two new
  state.db tables (`demo_contacts`, `demo_messages`), added with CREATE TABLE IF NOT EXISTS, nothing else changed.
- Demo mode on every part: banner, section headings, preview ("preview, not sent"), each history row, and the
  message text itself starts "DEMO - NOT SENT.".
- Fake numbers only (`+91 00000 0000N`), checked by the API and by a database CHECK; a test confirms no SMS code
  imports a network library. `SmsProvider` is an interface with no implementation; none is configured.
- Previews for lake alert leads ("not proof of encroachment") and heavy-rain advisories ("not an official warning");
  length shown as characters, GSM-7/UCS-2 and SMS parts (estimate). Send Test, Message History (simulated
  queued → sent → delivered, or failed), Clear Demo History (asks first). Changes need an analyst and are audited.
- Also fixed: the map legend covered the bottom of panels on many pages and sizes (made worse by the A2 credit line).
  The panel area now ends above the legend's measured height, and a layout test checks for any overlap.

## C result (2026-12-11)
- **Offline:** `scripts/demo.ps1` (production build, one address) served every page, the map package, glyphs,
  sprites and the APIs locally; the server process made no connection outside this laptop while every page was opened.
  The rain page shows the saved forecast, labelled as such; only an analyst's "Fetch new forecast" goes online.
- **Accessibility:** axe (WCAG 2.0–2.2 A/AA) now also covers `/reports`, `/admin`, `/trace` and `/signin`, desktop and
  phone, plus the offline health check for those pages. Keyboard, reduced-motion, layout and legend-overlap tests pass.
- **No WebGL:** new `e2e/fallback.spec.ts`: no intro, no street map, the static Sentinel-2 image with alt text, every
  page usable, no errors and no map files downloaded.
- **Bug fixed:** the Trace page asked for a saved trace for every image, so images without one logged a 404 in the
  console. It now asks only for images the trace list says are saved, and shows an error if that load fails. A test
  checks that a saved trace loads again after a reload.
- **Performance (intro flight, 1920 × 1040, cold start, fresh Edge profile, timed with requestAnimationFrame):**

  | GPU | Average | Slowest frames | Where |
  |---|---|---|---|
  | RTX 5050 (in-app browser, shaders cached) | 158–170 fps | up to 373 ms, 5–8 frames over 50 ms per run | 0.6 s, 4.5–7 s, 11 s |
  | RTX 5050 (Edge, no shader cache) | 129 fps | up to 495 ms | start (0–1.3 s) and street-map hand-off (11–14 s) |
  | RTX 5050 (Edge, shaders cached) | 147 fps | up to 278 ms (start), 167 ms (hand-off) | start, 11–12 s |
  | Radeon 780M integrated (Edge default) | 100 fps | up to 344 ms | start and hand-off |

  The hand-off pauses are MapLibre compiling its shaders (up to 132 ms each, measured); the browser keeps compiled
  shaders on disk, so they mostly go after the first run. Edge started by default used the **integrated** GPU.
- Not changed: the intro choreography (moving the map start earlier would move the pause onto the globe). Not
  measured: screen readers (NVDA/Narrator) and real touch; map panning smoothness beyond the intro.

### Presentation-day checklist
1. Windows Settings → System → Display → Graphics → Microsoft Edge → **High performance** (the RTX 5050); check
   `edge://gpu` shows NVIDIA. Plug in the charger.
2. Start `scripts\demo.ps1`, open http://localhost:8000 and let the intro play once (fills the shader cache), then
   open each page once. Present from that same Edge window, full screen (F11).
3. Fetch a fresh rain forecast while online if you want it current; otherwise the page says it is a saved copy.
