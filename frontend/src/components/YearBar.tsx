// Year timeline: one cyan line with a dot per year that has a satellite image, the chosen year large above
// it. Only observed years are shown (the backend's city images); the project makes no projections, so there
// are no future years. A radio group: one tab stop, arrow keys / Home / End move between years. On narrow
// screens the line scrolls sideways and the chosen year is kept in view.
import { useEffect, useRef, type KeyboardEvent } from 'react'
import type { CityYear } from '../lib/api'

interface Props {
  years: CityYear[]
  year: number
  onChange: (year: number) => void
}

export function YearBar({ years, year, onChange }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const trackRef = useRef<HTMLDivElement>(null)
  const index = Math.max(0, years.findIndex((y) => y.year === year))
  const chosen = years[index]
  const share = years.length > 1 ? index / (years.length - 1) : 0

  // keep the chosen year in view when the line scrolls sideways (narrow screens)
  useEffect(() => {
    const track = trackRef.current
    const btn = refs.current[index]
    if (!track || !btn || track.scrollWidth <= track.clientWidth) return
    const left = btn.offsetLeft - (track.clientWidth - btn.offsetWidth) / 2
    const reduced = document.documentElement.classList.contains('reduce-motion')
    track.scrollTo({ left, behavior: reduced ? 'auto' : 'smooth' })
  }, [index])

  const onKeyDown = (e: KeyboardEvent) => {
    const last = years.length - 1
    const to =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? Math.min(index + 1, last)
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? Math.max(index - 1, 0)
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : null
    if (to === null) return
    e.preventDefault()
    onChange(years[to].year)
    refs.current[to]?.focus()
  }

  return (
    <div className="timeline">
      <p className="timeline__now">
        <span key={chosen?.year} className="timeline__year-big data" aria-hidden="true">
          {chosen?.year}
        </span>
        {chosen && (
          <span className="timeline__meta">
            Observed · Sentinel-2 image of {chosen.date}
            {chosen.cloud_pct != null && ` · ${Math.round(chosen.cloud_pct)}% cloud`}
          </span>
        )}
      </p>
      <div className="timeline__track" ref={trackRef} role="radiogroup" aria-label="Image year" onKeyDown={onKeyDown}>
        <div className="timeline__rail" style={{ ['--share' as string]: share, ['--half' as string]: `${50 / Math.max(years.length, 1)}%` }}>
          <span className="timeline__line" aria-hidden="true" />
          <span className="timeline__fill" aria-hidden="true" />
          {years.map((y, i) => (
            <button
              key={y.year}
              ref={(el) => {
                refs.current[i] = el
              }}
              role="radio"
              aria-checked={i === index}
              tabIndex={i === index ? 0 : -1}
              className={`timeline__stop ${i === index ? 'is-active' : i < index ? 'is-past' : ''}`}
              onClick={() => onChange(y.year)}
              title={`City image: ${y.scene}, ${y.date}`}
            >
              <span className="timeline__dot" aria-hidden="true" />
              <span className="timeline__label data">{y.year}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
