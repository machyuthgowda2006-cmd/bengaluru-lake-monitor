// Home: the framed satellite map, four cards for the chosen lake and year, and three panels below
// (the year's satellite picture, the rain forecast, alerts to check). Every figure comes from the API; a
// missing value says so instead of showing a number.
import { Link, useLocation } from 'react-router-dom'
import { Bell, CloudRain, Droplets, Leaf, Ruler, Satellite, ShieldCheck } from 'lucide-react'
import { useApi, type Alert, type CityYear, type LakeDetail, type SceneImage, type YearRow } from '../../lib/api'
import { useMapSlot } from '../../lib/mapFrame'
import { formatDay, formatIST, forecastStatus, type WeatherView } from '../../lib/rain'
import { useSelectedLake } from '../../lib/selection'
import { Expandable } from '../Lightbox'
import { MapControls } from '../MapControls'

interface Props {
  lakes: LakeDetail[]
  years: CityYear[]
  year: number
}

const ha = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('en-IN', { maximumFractionDigits: 1 }))

export function HomePage({ lakes, years, year }: Props) {
  const slot = useMapSlot()
  const [selected] = useSelectedLake()
  // the chosen lake, else the largest one (named on every card, so it is never mistaken for a city figure)
  const lake = lakes.find((l) => l.lake_id === selected) ?? [...lakes].sort((a, b) => b.mapped_ha - a.mapped_ha)[0]
  const id = lake?.lake_id ?? null
  const history = useApi<YearRow[]>(id ? `/api/lakes/${id}/history?method=unet_v2` : null)
  const images = useApi<SceneImage[]>(id ? `/api/lakes/${id}/images?method=unet_v2` : null)
  const row = history.data?.find((r) => r.year === year)
  const scene = years.find((y) => y.year === year)

  return (
    <div className="home">
      <section className="home__map" aria-label="Satellite map">
        <div ref={slot} className="mapslot" />
        <MapControls lake={lake} />
      </section>

      <div className="home__cards">
        <StatusCard lake={lake} />
        <article className="card">
          <p className="card__head"><Ruler size={16} aria-hidden="true" /> Mapped area</p>
          <p className="card__value data">{ha(lake?.mapped_ha)} <small>ha</small></p>
          <p className="card__note">{lake ? `${lake.name}: the OpenStreetMap outline` : 'Loading…'}</p>
        </article>
        <article className="card">
          <p className="card__head"><Droplets size={16} aria-hidden="true" /> Open water</p>
          <p className="card__value data card__value--water">{ha(row?.water_ha)} <small>ha</small></p>
          <p className="card__note">{note(row, history.error, year, lake?.mapped_ha, row?.water_ha)}</p>
        </article>
        <article className="card">
          <p className="card__head"><Leaf size={16} aria-hidden="true" /> Vegetation</p>
          <p className="card__value data card__value--veg">{ha(row?.vegetation_ha)} <small>ha</small></p>
          <p className="card__note">{note(row, history.error, year, lake?.mapped_ha, row?.vegetation_ha)}</p>
        </article>
      </div>

      <div className="home__panels">
        <SatellitePanel lake={lake} year={year} images={images.data} error={images.error} sceneCloud={scene?.cloud_pct} />
        <RainPanel lake={lake} />
        <AlertsPanel />
      </div>
    </div>
  )
}

function note(row: YearRow | undefined, error: string | null | undefined, year: number, mapped?: number, v?: number | null) {
  if (error) return `Not available: ${error}`
  if (!row) return `No U-Net measurement for ${year}`
  const share = mapped && v != null ? ` · ${Math.round((v / mapped) * 100)}% of the outline` : ''
  return `U-Net, average of ${row.scenes} dry-season ${row.scenes === 1 ? 'scene' : 'scenes'} in ${year}${share}`
}

function StatusCard({ lake }: { lake?: LakeDetail }) {
  const open = lake?.open_alerts ?? 0
  return (
    <article className={`card card--status ${open ? 'is-warn' : 'is-ok'}`}>
      <p className="card__head"><ShieldCheck size={16} aria-hidden="true" /> Lake status</p>
      <p className="card__value card__value--name">{lake?.name ?? '—'}</p>
      <p className="card__state">
        <span className="card__dot" aria-hidden="true" />
        {!lake ? 'Loading…' : open ? `${open} ${open === 1 ? 'lead' : 'leads'} to check` : 'No open leads'}
      </p>
      <p className="card__note data">
        {lake ? `${lake.centroid_lat.toFixed(4)}° N, ${lake.centroid_lon.toFixed(4)}° E` : ''}
      </p>
    </article>
  )
}

function SatellitePanel({ lake, year, images, error, sceneCloud }: {
  lake?: LakeDetail; year: number; images?: SceneImage[] | null; error?: string | null; sceneCloud?: number
}) {
  const pic = images
    ?.filter((i) => i.year === year && !i.skipped && i.rgb_url)
    .sort((a, b) => b.date.localeCompare(a.date))[0]
  return (
    <section className="hpanel" aria-labelledby="h-sat">
      <h2 id="h-sat" className="hpanel__title"><Satellite size={16} aria-hidden="true" /> Satellite imagery</h2>
      {error ? (
        <p className="panel__note" role="alert">Not available: {error}</p>
      ) : !pic ? (
        <p className="panel__note">{images ? `No usable image of ${lake?.name ?? 'this lake'} in ${year}.` : 'Loading…'}</p>
      ) : (
        <div className="hpanel__sat">
          <Expandable title={`${lake?.name}, ${pic.date}`}>
            {(large) => (
              <img
                className={large ? 'hpanel__img hpanel__img--large' : 'hpanel__img'}
                src={pic.rgb_url!}
                alt={`Sentinel-2 true-colour image of ${lake?.name}, ${pic.date}`}
              />
            )}
          </Expandable>
          <dl className="hpanel__facts">
            <div><dt>Date</dt><dd className="data">{pic.date}</dd></div>
            <div><dt>Source</dt><dd>Sentinel-2 L2A</dd></div>
            <div><dt>Resolution</dt><dd className="data">10 m</dd></div>
            <div><dt>Cloud</dt><dd className="data">{pic.cloud_pct ?? sceneCloud ?? '—'}{(pic.cloud_pct ?? sceneCloud) != null && '%'}</dd></div>
          </dl>
        </div>
      )}
    </section>
  )
}

function RainPanel({ lake }: { lake?: LakeDetail }) {
  const w = useApi<WeatherView>('/api/weather', true)
  const days = w.data?.forecast?.lakes.find((l) => l.lake_id === lake?.lake_id)?.days.slice(0, 7) ?? []
  const status = w.data ? forecastStatus(w.data) : null
  const max = Math.max(1, ...days.map((d) => d.rain_mm ?? 0))
  return (
    <section className="hpanel" aria-labelledby="h-rain">
      <h2 id="h-rain" className="hpanel__title"><CloudRain size={16} aria-hidden="true" /> Rainfall forecast</h2>
      {w.error && !w.data ? (
        <p className="panel__note" role="alert">Weather not available: {w.error}</p>
      ) : !status ? (
        <p className="panel__note">Loading…</p>
      ) : !days.length ? (
        <p className="panel__note">{status.title}. {status.detail}</p>
      ) : (
        <>
          <p className={`hpanel__status is-${status.tone}`}>
            <span className="card__dot" aria-hidden="true" />
            {status.tone === 'current' ? 'Current forecast' : 'Saved forecast, not current'}
            {w.data?.forecast && <span> · updated {formatIST(w.data.forecast.fetched_at)}</span>}
          </p>
          <ol className="rainbars" style={{ gridTemplateColumns: `repeat(${days.length}, 1fr)` }} aria-label={`Daily rain forecast for ${lake?.name}, in millimetres`}>
            {days.map((d, i) => (
              <li key={d.date} style={{ ['--i' as string]: i }}>
                <span className="rainbars__mm data">{d.rain_mm == null ? '—' : d.rain_mm.toFixed(1)}</span>
                <span className="rainbars__bar" style={{ ['--h' as string]: (d.rain_mm ?? 0) / max }} aria-hidden="true" />
                <span className="rainbars__day">{formatDay(d.date).replace(/,.*/, '')}</span>
                <span className="sr-only">{formatDay(d.date)}: {d.rain_mm == null ? 'no value' : `${d.rain_mm.toFixed(1)} mm`}</span>
              </li>
            ))}
          </ol>
          <p className="panel__note">mm per day, the {days.length} days the saved forecast covers · {lake?.name}</p>
        </>
      )}
    </section>
  )
}

function AlertsPanel() {
  const { search } = useLocation()
  const a = useApi<Alert[]>('/api/alerts?method=unet_v2')
  const open = (a.data ?? []).filter((x) => x.status === 'NEEDS_HUMAN_CHECK')
  const shown = [...open].sort((x, y) => (y.date ?? '').localeCompare(x.date ?? '')).slice(0, 3)
  return (
    <section className="hpanel" aria-labelledby="h-alerts">
      <h2 id="h-alerts" className="hpanel__title"><Bell size={16} aria-hidden="true" /> Alerts</h2>
      {a.error ? (
        <p className="panel__note" role="alert">Alerts not available: {a.error}</p>
      ) : !a.data ? (
        <p className="panel__note">Loading…</p>
      ) : !open.length ? (
        <p className="panel__note">No leads waiting for a check.</p>
      ) : (
        <>
          <ul className="hpanel__alerts">
            {shown.map((x) => (
              <li key={x.alert_id} className={`is-${x.confidence}`}>
                <span className="card__dot" aria-hidden="true" />
                <span className="hpanel__alert-text">
                  <strong>{x.lake_name}</strong> {x.message}
                </span>
                <span className="data hpanel__alert-meta">{x.date ?? x.year} · {x.confidence}</span>
              </li>
            ))}
          </ul>
          <p className="panel__note">
            {open.length} leads to verify, not proof. <Link to={{ pathname: '/alerts', search }}>Review all alerts</Link>
          </p>
        </>
      )}
    </section>
  )
}
