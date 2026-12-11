// Year picker as a radio group: one tab stop, arrow keys / Home / End move between years.
import { useRef, type KeyboardEvent } from 'react'
import type { CityYear } from '../lib/api'

interface Props {
  years: CityYear[]
  year: number
  onChange: (year: number) => void
}

export function YearBar({ years, year, onChange }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const index = Math.max(0, years.findIndex((y) => y.year === year))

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
    <div className="yearbar" role="radiogroup" aria-label="Image year" onKeyDown={onKeyDown}>
      <span className="eyebrow" aria-hidden="true">
        Year
      </span>
      {years.map((y, i) => (
        <button
          key={y.year}
          ref={(el) => {
            refs.current[i] = el
          }}
          role="radio"
          aria-checked={i === index}
          tabIndex={i === index ? 0 : -1}
          className={`yearbar__btn data ${i === index ? 'is-active' : ''}`}
          onClick={() => onChange(y.year)}
          title={`City image: ${y.scene}, ${y.date}`}
        >
          {y.year}
        </button>
      ))}
    </div>
  )
}
