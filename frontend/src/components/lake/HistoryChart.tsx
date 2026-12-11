// Yearly land cover inside the lake outline, stacked in hectares (mean of that year's clear scenes).
// Clicking a year selects it everywhere (map and images). A hidden table carries the same numbers.
import type { YearRow } from '../../lib/api'

const CLASSES = [
  ['water_ha', 'Water', '--water'],
  ['vegetation_ha', 'Vegetation', '--vegetation'],
  ['built_ha', 'Built-up', '--built'],
  ['dry_ha', 'Dry ground', '--dry'],
] as const

interface Props {
  rows: YearRow[]
  years: number[]
  year: number
  onYear: (y: number) => void
}

const W = 100
const H = 46
const fmt = (v: number | null) => (v === null ? 'n/a' : v.toFixed(1))

export function HistoryChart({ rows, years, year, onYear }: Props) {
  const byYear = new Map(rows.map((r) => [r.year, r]))
  const total = (r: YearRow) => CLASSES.reduce((s, [k]) => s + (r[k] ?? 0), 0)
  const max = Math.max(1, ...rows.map(total))
  const slot = W / years.length
  const barW = slot * 0.62

  return (
    <div className="history">
      <svg viewBox={`0 0 ${W} ${H + 6}`} className="history__svg" aria-hidden="true">
        {[0.5, 1].map((f) => (
          <line key={f} x1={0} x2={W} y1={H - f * H} y2={H - f * H} className="history__grid" />
        ))}
        {years.map((y, i) => {
          const r = byYear.get(y)
          const x = i * slot + (slot - barW) / 2
          let top = H
          return (
            <g key={y} className={`history__bar ${y === year ? 'is-active' : ''}`} onClick={() => onYear(y)}>
              <rect x={i * slot} y={0} width={slot} height={H + 6} fill="transparent" />
              {r ? (
                CLASSES.map(([k, , color]) => {
                  const h = ((r[k] ?? 0) / max) * H
                  top -= h
                  return h > 0 ? <rect key={k} x={x} y={top} width={barW} height={h} fill={`var(${color})`} /> : null
                })
              ) : (
                <line x1={x} x2={x + barW} y1={H - 0.5} y2={H - 0.5} className="history__none" />
              )}
              <text x={i * slot + slot / 2} y={H + 5} className="history__year">
                {String(y).slice(2)}
              </text>
            </g>
          )
        })}
      </svg>
      <p className="panel__note data history__scale">Bar height = mapped area, {max.toFixed(0)} ha at the top line</p>
      <div className="sr-only">
      <table>
        <caption>Land cover inside the lake outline by year, hectares</caption>
        <thead>
          <tr>
            <th>Year</th>
            {CLASSES.map(([k, label]) => (
              <th key={k}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {years.map((y) => {
            const r = byYear.get(y)
            return (
              <tr key={y}>
                <td>{y}</td>
                {CLASSES.map(([k]) => (
                  <td key={k}>{r ? fmt(r[k]) : 'no clear scene'}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
      </div>
    </div>
  )
}
