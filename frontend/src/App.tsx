import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { IntroOverlay } from './components/IntroOverlay'
import { IntroVideo } from './components/IntroVideo'
import { SceneBoundary } from './components/SceneBoundary'
import { LakePage } from './components/lake/LakePage'
import { MapPage } from './components/MapPage'
import { AlertsPage } from './components/pages/AlertsPage'
import { ChangePage } from './components/pages/ChangePage'
import { CoverPage } from './components/pages/CoverPage'
import { SatellitePage } from './components/pages/SatellitePage'
import { SourcesPage } from './components/pages/SourcesPage'
import { RainPage } from './components/pages/RainPage'
import { SmsPage } from './components/pages/SmsPage'
import { TelegramPage } from './components/pages/TelegramPage'
import { AdminPage } from './components/pages/AdminPage'
import { ReportsPage } from './components/pages/ReportsPage'
import { SignInPage } from './components/pages/SignInPage'
import { TracePage } from './components/pages/TracePage'
import { TimelapsePage } from './components/pages/TimelapsePage'
import { OverviewPage } from './components/Pages'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { MapControls } from './components/MapControls'
import { HomePage } from './components/pages/HomePage'
import { Loading } from './components/Status'
import { YearBar } from './components/YearBar'
import { useApi, type CityMeta, type LakeDetail } from './lib/api'
import { useAuth } from './lib/auth'
import { useMapFrame } from './lib/mapCommands'
import { useMapSlot } from './lib/mapFrame'
import { useMotionPreference } from './lib/motion'
import { hasWebGL } from './lib/webgl'
import { useSelectedLake } from './lib/selection'
import type { Stage } from './three/Experience'

const Experience = lazy(() => import('./three/Experience').then((m) => ({ default: m.Experience })))
const GeoMap = lazy(() => import('./components/geo/GeoMap'))
/** The street map mounts this far into the flight, so its tiles are drawn before it fades in at Bengaluru. */
const MAP_MOUNT_AT = 0.68
/** The lake the opening flight lands on when the link names none: Bellandur, the largest of the 16. */
const DEFAULT_LAKE = 'bellandur'

// Loader reads three.js loading progress, so it is lazy too: three.js stays out of the first download.
const Loader = lazy(() => import('./components/Loader').then((m) => ({ default: m.Loader })))


export default function App() {
  // Film, then the login page, then the dashboard. The address is kept, so a deep link opens after signing in.
  const { user, checked } = useAuth()
  const { reduced: reducedMotion, setReduced } = useMotionPreference()
  const [webgl] = useState(hasWebGL)
  const appRef = useRef<HTMLDivElement>(null)
  const [mapFailed, setMapFailed] = useState(false)
  const [stage, setStage] = useState<Stage>(() => (sessionStorage.getItem('introSeen') ? 'explore' : 'intro'))
  const [progress, setProgress] = useState(0)
  // The opening film; the 3D globe flight plays instead if the film cannot (missing file, no decoder).
  const [film, setFilm] = useState<'video' | 'globe'>('video')
  /** true for the short fade from the film to the login page or dashboard */
  const [leaving, setLeaving] = useState(false)
  const city = useApi<CityMeta>('/api/city')
  const lakes = useApi<LakeDetail[]>('/api/lakes/details')
  const [year, setYear] = useState<number | null>(null)
  const [selected, setSelected] = useSelectedLake()
  const yearList = city.data?.years.map((y) => y.year) ?? []
  /** Pages that need the year list wait for it, showing a loading line inside a panel. */
  const ready = (page: () => ReactNode) =>
    city.data && year !== null ? (
      page()
    ) : (
      <section className="panel" aria-label="Loading">
        {city.error ? <p className="panel__note" role="alert">Data not available: {city.error}</p> : <Loading what="the city images" />}
      </section>
    )
  const { pathname } = useLocation()
  const navigate = useNavigate()

  // A lake clicked on the map: stay on the Lake explorer if it is open, otherwise show it on the 3D map page.
  const pickLake = useCallback(
    (id: string) => {
      if (pathname === '/lakes' || pathname === '/map') setSelected(id)
      else navigate({ pathname: '/map', search: `?lake=${encodeURIComponent(id)}` })
    },
    [pathname, setSelected, navigate],
  )

  useEffect(() => {
    if (city.data && year === null) setYear(city.data.years.at(-1)?.year ?? null)
  }, [city.data, year])

  const endIntro = useCallback(() => {
    sessionStorage.setItem('introSeen', '1')
    setLeaving(false)
    setStage('explore')
  }, [])
  // Leaving the film: it fades and zooms out over 0.7 s while the dashboard fades in (at once with reduced motion).
  const leaveTimer = useRef(0)
  const finishIntro = useCallback(() => {
    if (film !== 'video' || reducedMotion) return endIntro()
    setLeaving(true)
    window.clearTimeout(leaveTimer.current)
    leaveTimer.current = window.setTimeout(endIntro, 700)
  }, [film, reducedMotion, endIntro])
  useEffect(() => () => window.clearTimeout(leaveTimer.current), [])
  // Storyboard step 4: a flight that plays to the end lands on a lake (the one in the link, else Bellandur,
  // the largest). Skipping goes straight to the dashboard without choosing a lake.
  const selectedRef = useRef(selected)
  selectedRef.current = selected
  const introPlayedOut = useCallback(() => {
    finishIntro()
    if (!reducedMotion && !selectedRef.current) setSelected(DEFAULT_LAKE)
  }, [finishIntro, reducedMotion, setSelected])
  const replayIntro = useCallback(() => {
    setProgress(0)
    setStage('intro')
  }, [])

  // Reduced motion never plays the film (as with the flight): straight to the dashboard, no lake chosen.
  if (stage === 'intro' && reducedMotion && film === 'video') setStage('explore')

  const showIntro = stage === 'intro' && (film === 'video' ? !reducedMotion : webgl)
  const showStreetMap = !!user && webgl && !mapFailed && (!showIntro || progress >= MAP_MOUNT_AT)
  const staticMap = city.data && (
    <img
      className="fallback-map"
      src={city.data.years.at(-1)?.rgb_url}
      alt={`Sentinel-2 true-colour image of the Bengaluru study area, ${city.data.years.at(-1)?.date}`}
    />
  )

  // The map shows through the frame on screen (Home's, or the shared one behind the other pages).
  const slot = useMapSlot()
  const frame = useMapFrame()
  const framed = !!user && !showIntro && !!frame
  const frameVars = frame
    ? ({ '--fl': `${frame.left}px`, '--ft': `${frame.top}px`, '--fr': `${window.innerWidth - frame.right}px`,
        '--fb': `${window.innerHeight - frame.bottom}px` } as CSSProperties)
    : undefined
  const isHome = pathname === '/home'
  const currentLake = lakes.data?.find((l) => l.lake_id === selected)

  return (
    <div
      ref={appRef}
      className={`app ${showIntro && !leaving ? 'app--intro' : ''} ${leaving ? 'app--leaving' : ''} ${framed ? 'app--framed' : ''} ${framed && frame!.bottom - frame!.top < 90 ? 'app--frame-hidden' : ''}`}
      style={frameVars}
    >
      {showIntro && film === 'video' && (
        <IntroVideo leaving={leaving} onProgress={setProgress} onEnded={introPlayedOut} onFail={() => setFilm('globe')} />
      )}
      {showIntro && film === 'globe' && (
        <SceneBoundary fallback={staticMap}>
          <Suspense fallback={null}>
            <Experience reducedMotion={reducedMotion} city={city.data} onIntroDone={introPlayedOut} onProgress={setProgress} />
          </Suspense>
        </SceneBoundary>
      )}
      {showStreetMap && city.data && year !== null && (
        <SceneBoundary fallback={staticMap}>
          <Suspense fallback={null}>
            <GeoMap
              city={city.data}
              lakes={lakes.data ?? []}
              year={year}
              selected={selected}
              onPickLake={pickLake}
              handoff={showIntro && film === 'globe'}
              reducedMotion={reducedMotion}
              onFail={() => setMapFailed(true)}
            />
          </Suspense>
        </SceneBoundary>
      )}
      {user && !showIntro && (!webgl || mapFailed) && staticMap}

      {user && <a className="skiplink" href="#main">Skip to page content</a>}
      {showIntro && film === 'globe' && (
        // counts the globe's textures; the street map's files are local and need no loading screen
        <Suspense fallback={null}>
          <Loader />
        </Suspense>
      )}
      {showIntro && <IntroOverlay progress={progress} onSkip={finishIntro} />}

      {!user && checked && (!showIntro || leaving) && <SignInPage />}
      {user && <>
      <Sidebar />
      <TopBar reducedMotion={reducedMotion} onReducedMotion={setReduced} onReplayIntro={!reducedMotion && !showIntro ? replayIntro : undefined} />
      <main className={`stage ${isHome ? 'stage--home' : ''}`} id="main" tabIndex={-1}>
        <div className="stage__year">
          {city.data && year !== null && <YearBar years={city.data.years} year={year} onChange={setYear} />}
          {!city.data && city.error && <p className="banner">3D map data not ready: {city.error}</p>}
        </div>
        {!isHome && (
          <div className="stage__map">
            <div ref={slot} className="mapslot" />
            <MapControls lake={currentLake} />
          </div>
        )}
        <div className="stage__pages">
        <Routes>
          <Route path="/" element={<Navigate to="/home" replace />} />
          <Route path="/home" element={ready(() => <HomePage lakes={lakes.data ?? []} years={city.data?.years ?? []} year={year as number} />)} />
          <Route path="/overview" element={<OverviewPage />} />
          <Route path="/map" element={<MapPage lakes={lakes.data ?? []} error={lakes.error} />} />
          {/* Routes always exist, so a deep link never falls through to the redirect while data loads. */}
          <Route path="/lakes" element={ready(() => <LakePage lakes={lakes.data ?? []} years={yearList} year={year as number} onYear={setYear} />)} />
          <Route path="/alerts" element={<AlertsPage onYear={setYear} />} />
          <Route path="/rain" element={<RainPage />} />
          <Route path="/telegram" element={<TelegramPage />} />
          <Route path="/sms" element={<SmsPage />} />
          <Route path="/satellite" element={ready(() => <SatellitePage year={year as number} onYear={setYear} />)} />
          <Route path="/change" element={ready(() => <ChangePage lakes={lakes.data ?? []} years={yearList} />)} />
          <Route path="/cover" element={ready(() => <CoverPage year={year as number} />)} />
          <Route
            path="/timelapse"
            element={ready(() => (
              <TimelapsePage years={city.data?.years ?? []} year={year as number} onYear={setYear} lakes={lakes.data ?? []} />
            ))}
          />
          <Route path="/sources" element={<SourcesPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/reports" element={<ReportsPage lakes={lakes.data ?? []} />} />
          <Route path="/trace" element={<TracePage lakes={lakes.data ?? []} />} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
        </div>
      </main>
      <div className="legend" aria-label="Map legend">
        {[
          ['water', 'Water'],
          ['vegetation', 'Vegetation'],
          ['built', 'Built-up'],
          ['dry', 'Dry ground'],
        ].map(([k, label]) => (
          <span key={k}>
            <i style={{ background: `var(--${k})` }} aria-hidden="true" />
            {label}
          </span>
        ))}
        {showStreetMap && !showIntro && (
          <small className="legend__credit">
            Street map ©{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap contributors
            </a>
            , tiles by Protomaps. Imagery: modified Copernicus Sentinel-2.
          </small>
        )}
      </div>
      </>}
    </div>
  )
}
