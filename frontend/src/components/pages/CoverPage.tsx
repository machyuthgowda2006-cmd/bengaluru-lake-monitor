// Open water versus vegetation (weeds, marsh, shoreline) for every lake in one year, as shares of each
// lake's mapped area, so a 6 ha pond and the 315 ha Bellandur read on the same scale.
import { useNavigate } from 'react-router-dom'
import { useApi, type LakeYearRow } from '../../lib/api'
import { CLASSES } from '../../lib/labels'
import { Loading } from '../Status'

export function CoverPage({ year }: { year: number }) {
  const { data, error, loading } = useApi<LakeYearRow[]>(`/api/yearly?year=${year}&method=unet_v2`)
  const navigate = useNavigate()
  const rows = [...(data ?? [])].sort((p, q) => (q.water_ha ?? 0) / q.mapped_ha - (p.water_ha ?? 0) / p.mapped_ha)
  const pct = (v: number | null, r: LakeYearRow) => ((v ?? 0) / r.mapped_ha) * 100

  return (
    <section className="panel panel--wide panel--scroll" aria-labelledby="cover-h">
      <p className="eyebrow">Water &amp; vegetation</p>
      <h2 id="cover-h">Open water vs vegetation, {year}</h2>
      <p className="panel__note">
        Share of each lake's mapped outline, U-Net, mean of the year's clear scenes. Vegetation inside an outline
        can be floating weed, marsh or shoreline plants. Sorted by open water. Change the year with the year bar.
      </p>
      {loading && <Loading what={`${year} figures`} />}
      {error && <p className="panel__note" role="alert">Data not available: {error}</p>}
      {data && rows.length === 0 && <p className="panel__note">No clear scene for any lake in {year}.</p>}
      <ul className="coverlist">
        {rows.map((r) => (
          <li key={r.lake_id}>
            <button className="coverlist__btn" onClick={() => navigate({ pathname: '/lakes', search: `?lake=${r.lake_id}` })}>
              <span className="coverlist__name">{r.name}</span>
              <span className="sr-only">
                : vegetation {pct(r.vegetation_ha, r).toFixed(0)}%, built-up {pct(r.built_ha, r).toFixed(0)}%, dry{' '}
                {pct(r.dry_ha, r).toFixed(0)}%, open water
              </span>
              <span className="coverlist__bar" aria-hidden="true">
                {CLASSES.map(({ key, token }) => (
                  <i key={key} style={{ width: `${pct(r[key], r)}%`, background: `var(${token})` }} />
                ))}
              </span>
              <span className="data coverlist__val">{pct(r.water_ha, r).toFixed(0)}%</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="panel__note">Right-hand figure: open water as a share of the outline. Select a lake to open it.</p>
    </section>
  )
}
