// All alerts, filterable by method and confidence. Each is a lead with its evidence, and can be
// opened on the 3D map at its year.
import { useState } from 'react'
import { AlertReview } from '../AlertReview'
import { useNavigate } from 'react-router-dom'
import { useApi, type Alert, type Method } from '../../lib/api'
import { onRadioGroupKeyDown, radioTabIndex } from '../../lib/radioGroup'
import { Loading } from '../Status'
import { ALERT_KIND, METHOD_LABEL, STATUS_LABEL } from '../../lib/labels'

type MethodFilter = Method | 'both'
type ConfFilter = 'all' | 'high' | 'medium' | 'low'
type StatusFilter = 'all' | 'NEEDS_HUMAN_CHECK' | 'CONFIRMED' | 'DISMISSED'

function evidenceLine(a: Alert) {
  const e = a.evidence as { baseline_water_ha?: number; observed?: { water_ha?: number; dry_ha?: number } }
  if (e.baseline_water_ha == null || e.observed?.water_ha == null) return null
  return `Baseline water ${e.baseline_water_ha.toFixed(1)} ha (2017–2019 median) → ${e.observed.water_ha.toFixed(1)} ha in ${a.year}`
}

export function AlertsPage({ onYear }: { onYear: (y: number) => void }) {
  const [method, setMethod] = useState<MethodFilter>('unet_v2')
  const [conf, setConf] = useState<ConfFilter>('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [reload, setReload] = useState(0)
  const navigate = useNavigate()
  const { data, error, loading } = useApi<Alert[]>(`/api/alerts${reload ? `?r=${reload}` : ''}`, true)

  const shown = (data ?? [])
    .filter((a) => method === 'both' || a.method === method)
    .filter((a) => conf === 'all' || a.confidence === conf)
    .filter((a) => status === 'all' || a.status === status)
    .sort((a, b) => a.lake_name.localeCompare(b.lake_name) || a.year - b.year || a.method.localeCompare(b.method))
  const lakes = new Set(shown.map((a) => a.lake_name))

  const showOnMap = (a: Alert) => {
    onYear(a.year)
    navigate({ pathname: '/map', search: `?lake=${encodeURIComponent(a.lake_id)}` })
  }

  return (
    <section className="panel panel--wide panel--scroll" aria-labelledby="alerts-h">
      <p className="eyebrow">Alerts</p>
      <h2 id="alerts-h">Changes that held for two years</h2>
      <p className="panel__note">
        An alert means a lake's open water, dry ground or weed cover moved well away from its 2017–2019 baseline and
        stayed there two years in a row. It is a lead to check on the ground, not proof of encroachment.
      </p>

      <div className="filters">
        <div className="seg" role="radiogroup" aria-label="Method" onKeyDown={onRadioGroupKeyDown}>
          {(['unet_v2', 'rules_v1', 'both'] as const).map((m) => (
            <button key={m} role="radio" aria-checked={method === m} tabIndex={radioTabIndex(method === m)}
              className={`seg__btn ${method === m ? 'is-active' : ''}`} onClick={() => setMethod(m)}>
              {m === 'both' ? 'Both' : METHOD_LABEL[m]}
            </button>
          ))}
        </div>
        <label className="filters__field">
          <span className="eyebrow">Confidence</span>
          <select className="select" value={conf} onChange={(e) => setConf(e.target.value as ConfFilter)}>
            <option value="all">All</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label className="filters__field">
          <span className="eyebrow">Review</span>
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
            <option value="all">All</option>
            <option value="NEEDS_HUMAN_CHECK">{STATUS_LABEL.NEEDS_HUMAN_CHECK}</option>
            <option value="CONFIRMED">{STATUS_LABEL.CONFIRMED}</option>
            <option value="DISMISSED">{STATUS_LABEL.DISMISSED}</option>
          </select>
        </label>
      </div>

      {loading && !data && <Loading what="alerts" />}
      {error && <p className="panel__note" role="alert">Alerts not available: {error}</p>}
      {data && (
        <p className="panel__note data" aria-live="polite">
          {shown.length} alert{shown.length === 1 ? '' : 's'} on {lakes.size} lake{lakes.size === 1 ? '' : 's'}
        </p>
      )}
      {data && shown.length === 0 && <p className="panel__note">No alert matches these filters.</p>}

      <ul className="alertlist">
        {shown.map((a) => (
          <li key={a.alert_id} className="alertlist__item">
            <p className="alertlist__head">
              <strong>{a.lake_name}</strong>
              <span className="data">{a.year}</span>
              <span className={`chip chip--${a.confidence}`}>{a.confidence} confidence</span>
            </p>
            <p className="alertlist__msg">
              <strong>{ALERT_KIND[a.kind] ?? a.kind}.</strong> {a.message}
            </p>
            {evidenceLine(a) && <p className="panel__note data">{evidenceLine(a)}</p>}
            <p className="panel__note">
              {METHOD_LABEL[a.method]} · {STATUS_LABEL[a.status] ?? a.status} · {a.confidence_note}
            </p>
            <AlertReview alert={a} onSaved={() => setReload((n) => n + 1)} />
            <button className="btn alertlist__go" onClick={() => showOnMap(a)}>
              Show {a.lake_name} in {a.year} on the map
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
