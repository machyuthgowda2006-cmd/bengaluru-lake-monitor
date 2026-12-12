// 2017 -> 2025 played on the 3D map: each step changes the year and the scan line sweeps the new
// class map in. User-started and pausable; no autoplay (WCAG 2.2.2), and with reduced motion the
// years still step but the map swaps without the sweep.
import { useEffect, useRef, useState } from 'react'
import type { CityYear, LakeDetail, SceneImage } from '../../lib/api'
import { useApi } from '../../lib/api'
import { useSelectedLake } from '../../lib/selection'
import { Expandable } from '../Lightbox'
import JellyRadio from '../bits/JellyRadio'
import RefineFrame, { type RefineStatus } from '../bits/RefineFrame'

const SPEEDS = [
  { label: 'Slow', ms: 4000 },
  { label: 'Normal', ms: 2600 },
  { label: 'Fast', ms: 1600 },
]

interface Props {
  years: CityYear[]
  year: number
  onYear: (y: number) => void
  lakes: LakeDetail[]
}

export function TimelapsePage({ years, year, onYear, lakes }: Props) {
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [ratios, setRatios] = useState<Record<string, number>>({})
  const [selected] = useSelectedLake()
  const lake = lakes.find((lk) => lk.lake_id === selected)
  const images = useApi<SceneImage[]>(lake ? `/api/lakes/${lake.lake_id}/images?method=unet_v2` : null)
  const idx = Math.max(0, years.findIndex((y) => y.year === year))
  const yearRef = useRef(idx)
  yearRef.current = idx

  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => {
      const next = (yearRef.current + 1) % years.length
      onYear(years[next].year)
    }, SPEEDS[speed].ms)
    return () => clearInterval(t)
  }, [playing, speed, years, onYear])

  const step = (d: number) => {
    setPlaying(false)
    onYear(years[Math.min(years.length - 1, Math.max(0, idx + d))].year)
  }
  const current = years[idx]
  const lakeScene = images.data?.find((s) => s.year === year && !s.skipped && s.rgb_url)

  return (
    <section className="panel panel--scroll" aria-labelledby="tl-h">
      <p className="eyebrow">Time-lapse</p>
      <h2 id="tl-h">
        <span className="data tl__year">{year}</span>
      </h2>
      <p className="panel__note data" aria-live="polite">
        City image {current?.date} · {current?.scene} · cloud {current?.cloud_pct}%
      </p>

      <div className="tl__controls">
        <button className="btn" onClick={() => step(-1)} disabled={idx === 0} >
          <span aria-hidden="true">‹</span> Previous<span className="sr-only"> year</span>
        </button>
        <button className="btn btn--primary tl__play" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
          {playing ? 'Pause' : 'Play 2017–2025'}
        </button>
        <button className="btn" onClick={() => step(1)} disabled={idx === years.length - 1} >
          Next<span className="sr-only"> year</span> <span aria-hidden="true">›</span>
        </button>
      </div>
      <JellyRadio
        ariaLabel="Speed"
        items={SPEEDS.map((s) => s.label)}
        value={SPEEDS[speed].label}
        onChange={(_, i) => setSpeed(i)}
        chipColor="#0a1628"
        activeColor="#43d3e6"
        textColor="#e6eef7"
        activeTextColor="#050b16"
        size="lg"
        radius={6}
        swell={0.12}
      />
      <div className="tl__track" aria-hidden="true">
        {years.map((y, i) => (
          <span key={y.year} className={i <= idx ? 'is-done' : ''} />
        ))}
      </div>
      <p className="panel__note">
        One clear dry-season image per year. Watch the water (blue) and dry ground (orange) inside the outlines. Plays in a
        loop until paused.
      </p>

      {lake && (
        <>
          <h3 className="subhead">{lake.name}, {year}</h3>
          {lakeScene?.rgb_url ? (
            <Expandable title={`${lake.name}, ${lakeScene.date}`}>
              {(large) =>
                large ? (
                  <img className="tl__lake tl__lake--large" src={lakeScene.rgb_url as string}
                    alt={`True-colour image of ${lake.name}, ${lakeScene.date}`} />
                ) : (
                  <LakePicture key={lakeScene.rgb_url} url={lakeScene.rgb_url as string}
                    alt={`True-colour image of ${lake.name}, ${lakeScene.date}`}
                    ratio={ratios[lake.lake_id]} onRatio={(r) => setRatios((m) => ({ ...m, [lake.lake_id]: r }))} />
                )
              }
            </Expandable>
          ) : (
            <p className="panel__note">No clear image of {lake.name} in {year}.</p>
          )}
        </>
      )}
      {!lake && <p className="panel__note">Pick a lake on the 3D map to follow it here as well.</p>}
    </section>
  )
}

// Each lake's pictures share one size, learnt from the first one that loads, so the box keeps its shape year to year.
const PICTURE_LABELS = { generating: 'Loading', complete: 'Loaded', error: 'Could not load' }

/** The year's lake picture, sharpening from coarse pixels once it has loaded (instant with reduced motion). */
function LakePicture({ url, alt, ratio, onRatio }: { url: string; alt: string; ratio?: number; onRatio: (r: number) => void }) {
  const [status, setStatus] = useState<RefineStatus>('generating')
  return (
    <RefineFrame status={status} alt={alt} labels={PICTURE_LABELS} aspectRatio={String(ratio ?? 4 / 3)} width={4000}
      radius={4} background="#0a1628" color="#e6eef7" stageDuration={150} hideAfter={900} className="tl__frame">
      <img src={url} alt="" draggable={false}
        onLoad={(e) => {
          onRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)
          setStatus('complete')
        }}
        onError={() => setStatus('error')} />
    </RefineFrame>
  )
}
