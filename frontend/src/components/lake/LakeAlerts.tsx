// The lake's alerts with the evidence behind each. Always framed as leads to check on the ground.
import type { Alert } from '../../lib/api'
import { ALERT_KIND, METHOD_LABEL, STATUS_LABEL } from '../../lib/labels'

export function LakeAlerts({ alerts }: { alerts: Alert[] }) {
  if (!alerts.length)
    return <p className="panel__note">No alert: no change held for two years in a row against the 2017–2019 baseline.</p>
  return (
    <ul className="alertlist">
      {alerts.map((a) => (
        <li key={a.alert_id} className="alertlist__item">
          <p className="alertlist__head">
            <span className="data">{a.year}</span>
            <strong>{ALERT_KIND[a.kind] ?? a.kind}</strong>
            <span className={`chip chip--${a.confidence}`}>{a.confidence} confidence</span>
          </p>
          <p className="alertlist__msg">{a.message}</p>
          <p className="panel__note">
            {METHOD_LABEL[a.method]} · {STATUS_LABEL[a.status] ?? a.status} ·{' '}
            {a.confidence_note}
          </p>
        </li>
      ))}
    </ul>
  )
}
