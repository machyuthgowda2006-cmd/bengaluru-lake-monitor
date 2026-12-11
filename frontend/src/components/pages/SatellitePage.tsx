// Every Sentinel-2 scene the results are built from, with how each was used.
import { useApi, type Scene } from '../../lib/api'
import { Loading } from '../Status'

export function SatellitePage({ year, onYear }: { year: number; onYear: (y: number) => void }) {
  const { data, error, loading } = useApi<Scene[]>('/api/scenes')
  const study = (data ?? []).filter((s) => s.product === 'v2 study area')
  const v1 = (data ?? []).filter((s) => s.product !== 'v2 study area')
  const offsets = (data ?? []).filter((s) => s.offset_removed).length

  const table = (rows: Scene[], caption: string, cityColumn: boolean) => (
    <div className="tablewrap" tabIndex={0} role="region" aria-label={caption}><table className="datatable">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col">Scene</th>
          <th scope="col" className="num">Lakes used</th>
          <th scope="col" className="num">Cloud over lakes</th>
          {cityColumn && <th scope="col">City map</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => (
          <tr key={s.scene_id} className={s.city_rgb_url && s.year === year ? 'is-active' : ''}>
            <td className="data">{s.date}</td>
            <td className="data datatable__id">{s.scene_id}</td>
            <td className="data num">
              {s.lakes_observed - s.lakes_skipped}/{s.lakes_observed}
            </td>
            <td className="data num">{s.mean_lake_cloud_pct == null ? '—' : `${s.mean_lake_cloud_pct.toFixed(1)}%`}</td>
            {cityColumn && (
              <td>
                {s.city_rgb_url ? (
                  <button className="chip chip--btn" aria-pressed={s.year === year} onClick={() => onYear(s.year)}>
                    Show {s.year}
                  </button>
                ) : (
                  <span className="panel__note">—</span>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table></div>
  )

  return (
    <section className="panel panel--wide panel--scroll" aria-labelledby="sat-h">
      <p className="eyebrow">Satellite images</p>
      <h2 id="sat-h">Every scene used</h2>
      {loading && <Loading what="scenes" />}
      {error && <p className="panel__note" role="alert">Scene list not available: {error}</p>}
      {data && (
        <>
          <p className="panel__note">
            Sentinel-2 Level-2A, 10 m pixels. Scenes were searched in January–April and every image used was taken in
            January–March, so every year is compared in the same dry season. {study.length} study-area scenes feed the U-Net results; {v1.length} lake-window scenes feed the
            v1 rules. The +1000 offset of processing baseline 04.00 was removed from {offsets} scene
            {offsets === 1 ? '' : 's'}. A lake is skipped in a U-Net scene when more than 5% of it is under cloud; the v1 rules only used scenes with at most 1% cloud over the lake.
          </p>
          <h3 className="subhead">Study area, U-Net (v2)</h3>
          {table(study, 'Study-area scenes used by the U-Net', true)}
          <h3 className="subhead">Lake windows, rules (v1)</h3>
          {table(v1, 'Lake-window scenes used by the v1 rules', false)}
          <p className="panel__note">
            "City map" marks the clearest scene of each year, shown on the 3D map. Lakes used = lakes measured in
            that scene out of those it covers.
          </p>
        </>
      )}
    </section>
  )
}
