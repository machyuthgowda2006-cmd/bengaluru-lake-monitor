// 2017 -> 2025 played on the 3D map: each step changes the year and the scan line sweeps the new
// class map in. User-started and pausable; no autoplay (WCAG 2.2.2), and with reduced motion the
// years still step but the map swaps without the sweep.
import { useEffect, useRef, useState } from 'react'
import type { CityYear, LakeDetail, SceneImage } from '../../lib/api'
import { useApi } from '../../lib/api'
import { useSelectedLake } from '../../lib/selection'
import { onRadioGroupKeyDown, radioTabIndex } from '../../lib/radioGroup'
import { Expandable } from '../Lightbox'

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
      <div className="seg" role="radiogroup" aria-label="Speed" onKeyDown={onRadioGroupKeyDown}>
        {SPEEDS.map((s, i) => (
          <button key={s.label} role="radio" aria-checked={speed === i} tabIndex={radioTabIndex(speed === i)}
            className={`seg__btn ${speed === i ? 'is-active' : ''}`} onClick={() => setSpeed(i)}>
            {s.label}
          </button>
        ))}
      </div>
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
              {(large) => (
                <img className={`tl__lake ${large ? 'tl__lake--large' : ''}`} src={lakeScene.rgb_url as string}
                  alt={`True-colour image of ${lake.name}, ${lakeScene.date}`} />
              )}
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
