// Downloads: PDF summaries (per lake and city), CSV tables and the lake outlines as GeoJSON.
// Every value in them comes from the database, the same figures the pages show.
import { Download, FileText } from 'lucide-react'
import type { LakeDetail } from '../../lib/api'
import { PdfArt } from '../PdfArt'
import { useSelectedLake } from '../../lib/selection'

export function ReportsPage({ lakes }: { lakes: LakeDetail[] }) {
  const [selected, setSelected] = useSelectedLake()
  const sorted = [...lakes].sort((a, b) => a.name.localeCompare(b.name))
  const lake = lakes.find((lk) => lk.lake_id === selected)

  return (
    <section className="panel panel--wide panel--scroll report-console" aria-labelledby="reports-h">
      <div className="report-console__head">
        <div>
          <p className="eyebrow">Reports</p>
          <h2 id="reports-h" className="report-console__title">
            <FileText className="report-console__icon" size={28} strokeWidth={1.5} aria-hidden="true" />
            Download the results
          </h2>
        </div>
        <PdfArt />
        <p className="panel__note report-console__lead">
          Built on request from the project database: the same figures as the pages, with the sources and the warning
          that alerts are leads to check, not proof.
        </p>
      </div>

      <h3 className="subhead report-console__subhead">
        <FileText size={18} strokeWidth={1.75} aria-hidden="true" />
        One lake (PDF)
      </h3>
      <div className="filters">
        <label className="filters__field">
          <span className="eyebrow">Lake</span>
          <select className="select" value={lake?.lake_id ?? ''} onChange={(e) => setSelected(e.target.value || null)}>
            <option value="">Choose a lake…</option>
            {sorted.map((lk) => (
              <option key={lk.lake_id} value={lk.lake_id}>{lk.name}</option>
            ))}
          </select>
        </label>
        {lake ? (
          <a className="btn btn--primary report-console__download" href={`/api/reports/lake/${lake.lake_id}.pdf`} download>
            <Download size={18} strokeWidth={2} aria-hidden="true" />
            Download {lake.name} report (PDF)
          </a>
        ) : (
          <span className="panel__note">Choose a lake to download its report.</span>
        )}
      </div>
      <p className="panel__note">Land cover per year (chart and table) and every alert with its review.</p>

      <h3 className="subhead">Whole study area</h3>
      <ul className="downloads">
        <li>
          <a className="btn" href="/api/reports/city.pdf" download>City summary (PDF)</a>
          <span className="panel__note">All 16 lakes in their latest year, open-water shares, U-Net alerts.</span>
        </li>
        <li>
          <a className="btn" href="/api/reports/yearly.csv?method=unet_v2" download>Yearly figures, U-Net (CSV)</a>
          <span className="panel__note">Hectares per lake and year: water, vegetation, built-up, dry, with spread.</span>
        </li>
        <li>
          <a className="btn" href="/api/reports/yearly.csv?method=rules_v1" download>Yearly figures, rules v1 (CSV)</a>
          <span className="panel__note">The comparison method, for the lakes it covers.</span>
        </li>
        <li>
          <a className="btn" href="/api/reports/alerts.csv" download>Alerts with reviews (CSV)</a>
          <span className="panel__note">Both methods, with status, reviewer notes and evidence.</span>
        </li>
        <li>
          <a className="btn" href="/api/reports/lakes.geojson" download>Lake outlines (GeoJSON)</a>
          <span className="panel__note">OpenStreetMap outlines with latest water and open alerts, for QGIS or geojson.io.</span>
        </li>
      </ul>
      <p className="panel__note">Map data © OpenStreetMap contributors (ODbL). Contains modified Copernicus Sentinel data.</p>
    </section>
  )
}
