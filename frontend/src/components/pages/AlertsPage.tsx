// All alerts, filterable by method and confidence. Each is a lead with its evidence, and can be
// opened on the 3D map at its year.
import { useState } from 'react'
import { AlertReview } from '../AlertReview'
import { useNavigate } from 'react-router-dom'
import { useApi, type Alert, type Method } from '../../lib/api'
import RubberSegment from '../bits/RubberSegment'
import SwipeRow from '../bits/SwipeRow'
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
  // Alerts swiped away. Only hides them on this page until you leave it; the alert itself is never changed.
  const [hidden, setHidden] = useState<ReadonlySet<number>>(() => new Set())
  const navigate = useNavigate()
  const { data, error, loading } = useApi<Alert[]>(`/api/alerts${reload ? `?r=${reload}` : ''}`, true)

  const shown = (data ?? [])
    .filter((a) => method === 'both' || a.method === method)
    .filter((a) => conf === 'all' || a.confidence === conf)
    .filter((a) => status === 'all' || a.status === status)
    .sort((a, b) => a.lake_name.localeCompare(b.lake_name) || a.year - b.year || a.method.localeCompare(b.method))
  const visible = shown.filter((a) => !hidden.has(a.alert_id))
  const hiddenHere = shown.length - visible.length
  const lakes = new Set(visible.map((a) => a.lake_name))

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
        {/* Drag the pill, tap a method, or use the arrow keys. */}
        <RubberSegment
          aria-label="Method"
          items={(['unet_v2', 'rules_v1', 'both'] as const).map((m) => ({ value: m, label: m === 'both' ? 'Both' : METHOD_LABEL[m] }))}
          value={method}
          onChange={(v) => setMethod(v as MethodFilter)}
          trackColor="#0a1628"
          thumbColor="#43d3e6"
          textColor="#e6eef7"
          activeTextColor="#050b16"
          size="lg"
          radius={6}
          equalSlots={false}
        />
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
          {visible.length} alert{visible.length === 1 ? '' : 's'} on {lakes.size} lake{lakes.size === 1 ? '' : 's'}
          {hiddenHere > 0 && <> · {hiddenHere} hidden for now</>}
        </p>
      )}
      {data && shown.length > 0 && (
        <p className="panel__note">
          Swipe an alert left to hide it while you work through the list (or focus it and press ←). Hiding does not
          change or close the alert.{' '}
          {hidden.size > 0 && (
            <button className="btn" onClick={() => setHidden(new Set())}>
              Show hidden alerts
            </button>
          )}
        </p>
      )}
      {data && shown.length === 0 && <p className="panel__note">No alert matches these filters.</p>}

      <ul className="alertlist">
        {visible.map((a) => (
          <li key={a.alert_id} className="alertlist__row">
            <SwipeRow
              label={`${a.lake_name} ${a.year} alert`}
              toggleLabel="Hide options"
              actions={[{ id: 'hide', label: 'Hide', icon: <EyeOffIcon /> }]}
              onCommit={() => setHidden((prev) => new Set(prev).add(a.alert_id))}
              actionColor="#8a9db5"
              drawerColor="#1b3047"
              rowColor="#0a1628"
              textColor="#e6eef7"
              radius={4}
              actionWidth={88}
              collapseMs={220}
            >
              <div className="alertlist__item">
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
              </div>
            </SwipeRow>
          </li>
        ))}
      </ul>
    </section>
  )
}

function EyeOffIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3.2 4.1M6.6 6.6C4 8.3 2.5 12 2.5 12s3.5 7 9.5 7a9.6 9.6 0 0 0 4.4-1" />
    </svg>
  )
}
