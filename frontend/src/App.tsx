import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { IntroOverlay } from './components/IntroOverlay'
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
import { Loading } from './components/Status'
import { YearBar } from './components/YearBar'
import { useApi, type CityMeta, type LakeDetail } from './lib/api'
import { useMotionPreference } from './lib/motion'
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

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

export default function App() {
  const { reduced: reducedMotion, setReduced } = useMotionPreference()
  const [webgl] = useState(hasWebGL)
  const appRef = useRef<HTMLDivElement>(null)
  const legendRef = useRef<HTMLDivElement>(null)
  const [mapFailed, setMapFailed] = useState(false)
  const [stage, setStage] = useState<Stage>(() => (sessionStorage.getItem('introSeen') ? 'explore' : 'intro'))
  const [progress, setProgress] = useState(0)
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

  const finishIntro = useCallback(() => {
    sessionStorage.setItem('introSeen', '1')
    setStage('explore')
  }, [])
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

  const showIntro = stage === 'intro' && webgl
  const showStreetMap = webgl && !mapFailed && (!showIntro || progress >= MAP_MOUNT_AT)
  const staticMap = city.data && (
    <img
      className="fallback-map"
      src={city.data.years.at(-1)?.rgb_url}
      alt={`Sentinel-2 true-colour image of the Bengaluru study area, ${city.data.years.at(-1)?.date}`}
    />
  )

  // The panels end above the map legend, whatever its height (it wraps on narrow screens), so it never
  // covers the bottom of a panel.
  useEffect(() => {
    const legend = legendRef.current
    const app = appRef.current
    if (!legend || !app) return
    const fit = () => app.style.setProperty('--legend-h', `${Math.ceil(legend.getBoundingClientRect().height)}px`)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(legend)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={appRef} className={`app ${showIntro ? 'app--intro' : ''}`}>
      {showIntro && (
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
              handoff={showIntro}
              reducedMotion={reducedMotion}
              onFail={() => setMapFailed(true)}
            />
          </Suspense>
        </SceneBoundary>
      )}
      {!showIntro && (!webgl || mapFailed) && staticMap}

      <a className="skiplink" href="#main">
        Skip to page content
      </a>
      {showIntro && (
        // counts the globe's textures; the street map's files are local and need no loading screen
        <Suspense fallback={null}>
          <Loader />
        </Suspense>
      )}
      {showIntro && <IntroOverlay progress={progress} onSkip={finishIntro} />}

      <Sidebar reducedMotion={reducedMotion} onReducedMotion={setReduced} onReplayIntro={webgl && !reducedMotion && !showIntro ? replayIntro : undefined} />
      <main className="stage" id="main" tabIndex={-1}>
        {city.data && year !== null && <YearBar years={city.data.years} year={year} onChange={setYear} />}
        {!city.data && city.error && <p className="banner">3D map data not ready: {city.error}</p>}
        <Routes>
          <Route path="/" element={<Navigate to="/overview" replace />} />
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
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/reports" element={<ReportsPage lakes={lakes.data ?? []} />} />
          <Route path="/trace" element={<TracePage lakes={lakes.data ?? []} />} />
          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Routes>
      </main>
      <div ref={legendRef} className="legend" aria-label="Map legend">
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
    </div>
  )
}
