// SMS Alert Centre, DEMO MODE ONLY (add-on B2). Fake contacts, message previews and simulated sending.
// Nothing on this page can send a text message: the API has no SMS provider and accepts only fake numbers.
import { useEffect, useState, type FormEvent } from 'react'
import { getJSON, useApi, type Alert } from '../../lib/api'
import { hasRole, send, useAuth } from '../../lib/auth'
import { ALERT_KIND } from '../../lib/labels'
import { formatDay, formatIST, type WeatherView } from '../../lib/rain'
import { Loading } from '../Status'

interface DemoContact { contact_id: number; name: string; number: string }
interface Preview { text: string; chars: number; encoding: string; segments: number }
interface DemoMessage extends Preview {
  message_id: number
  contact_name: string
  number: string
  kind: 'alert' | 'rain'
  created_at: string
  created_by: string
  status: 'queued' | 'sent' | 'delivered' | 'failed'
}

const STATUS_TEXT: Record<DemoMessage['status'], string> = {
  queued: 'Queued (simulated)',
  sent: 'Sent (simulated)',
  delivered: 'Delivered (simulated)',
  failed: 'Failed (simulated)',
}

const sizeLine = (p: Preview) =>
  `${p.chars} characters · ${p.encoding} · ${p.segments} SMS part${p.segments === 1 ? '' : 's'} (estimate)`

function Demo() {
  return <span className="chip chip--demo">Demo</span>
}

export function SmsPage() {
  const { user } = useAuth()
  const analyst = hasRole(user, 'analyst')
  const [tick, setTick] = useState(0)
  const contacts = useApi<DemoContact[]>(`/api/sms/contacts?r=${tick}`, true)
  const history = useApi<DemoMessage[]>(`/api/sms/history?r=${tick}`, true)
  const alerts = useApi<Alert[]>('/api/alerts?method=unet_v2')
  const rain = useApi<WeatherView>('/api/weather')
  const reload = () => setTick((n) => n + 1)

  // While a simulated message is still on its way, check its status every second.
  const moving = history.data?.some((m) => m.status === 'queued' || m.status === 'sent')
  useEffect(() => {
    if (!moving) return
    const t = window.setTimeout(() => setTick((n) => n + 1), 1000)
    return () => window.clearTimeout(t)
  }, [moving, history.data])

  return (
    <section className="panel panel--wide panel--scroll" aria-labelledby="sms-h">
      <p className="eyebrow">SMS Alert Centre</p>
      <h2 id="sms-h">Text-message alerts: demo</h2>
      <div className="demobanner" role="note">
        <p className="demobanner__title">Demo mode</p>
        <p className="demobanner__text">
          No text message is ever sent. Contacts can only use the fake numbers +91 00000 00000 to +91 00000 00009,
          so no real phone number is stored, and delivery is simulated. No SMS service is connected.
        </p>
      </div>

      <h3 className="subhead">Demo contacts <Demo /></h3>
      {contacts.loading && !contacts.data && <Loading what="demo contacts" />}
      {contacts.error && <p className="form__error" role="alert">Demo contacts not available: {contacts.error}</p>}
      {contacts.data && contacts.data.length === 0 && <p className="panel__note">No demo contacts yet.</p>}
      {contacts.data && contacts.data.length > 0 && (
        <ul className="smscontacts" aria-label="Demo contacts">
          {contacts.data.map((c) => (
            <li key={c.contact_id}>
              <span>{c.name}</span> <span className="data">{c.number}</span>
              {analyst && <RemoveContact contact={c} onDone={reload} />}
            </li>
          ))}
        </ul>
      )}
      {analyst ? <AddContact onDone={reload} /> : <p className="panel__note">Analysts can add demo contacts and send tests.</p>}

      <h3 className="subhead">Message <Demo /></h3>
      <Compose
        contacts={contacts.data ?? []}
        alerts={(alerts.data ?? []).filter((a) => a.status !== 'DISMISSED')}
        rain={rain.data}
        canSend={analyst}
        onSent={reload}
      />

      <h3 className="subhead">Demo message history <Demo /></h3>
      {history.loading && !history.data && <Loading what="demo message history" />}
      {history.error && <p className="form__error" role="alert">Demo history not available: {history.error}</p>}
      {history.data && history.data.length === 0 && <p className="panel__note">No demo messages yet.</p>}
      {history.data && history.data.length > 0 && (
        <ul className="alertlist" aria-label="Demo message history">
          {history.data.map((m) => (
            <li key={m.message_id} className="alertlist__item">
              <p className="alertlist__head">
                <Demo />
                <strong>{m.contact_name}</strong>
                <span className="data">{m.number}</span>
                <span className={`chip chip--sms-${m.status}`}>{STATUS_TEXT[m.status]}</span>
              </p>
              <p className="smsmsg data">{m.text}</p>
              <p className="panel__note">
                {m.kind === 'alert' ? 'Lake alert lead' : 'Heavy-rain advisory'} · {formatIST(m.created_at)} · by {m.created_by} · {sizeLine(m)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {analyst && history.data && history.data.length > 0 && <ClearHistory count={history.data.length} onDone={reload} />}
    </section>
  )
}

function AddContact({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('')
  const [number, setNumber] = useState('+91 00000 0000')
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    try {
      await send('POST', '/api/sms/contacts', { name, number })
      setName('')
      setNumber('+91 00000 0000')
      onDone()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <form className="smsform" onSubmit={submit} aria-label="Add a demo contact">
      <label className="filters__field">
        <span className="eyebrow">Name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
      </label>
      <label className="filters__field">
        <span className="eyebrow">Demo number</span>
        <input className="input data" value={number} onChange={(e) => setNumber(e.target.value)} required
          aria-describedby="sms-number-hint" inputMode="tel" autoComplete="off" />
      </label>
      <button className="btn" type="submit">Add demo contact</button>
      <p id="sms-number-hint" className="panel__note smsform__hint">Only +91 00000 0000 followed by one digit. Real numbers are refused.</p>
      {error && <p className="form__error smsform__hint" role="alert">{error}</p>}
    </form>
  )
}

function RemoveContact({ contact, onDone }: { contact: DemoContact; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const remove = async () => {
    try {
      await send('DELETE', `/api/sms/contacts/${contact.contact_id}`)
      onDone()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <>
      <button className="btn btn--quiet" onClick={remove} aria-label={`Remove demo contact ${contact.name}`}>Remove</button>
      {error && <span className="form__error" role="alert">{error}</span>}
    </>
  )
}

function Compose({ contacts, alerts, rain, canSend, onSent }: {
  contacts: DemoContact[]; alerts: Alert[]; rain: WeatherView | null; canSend: boolean; onSent: () => void
}) {
  const [source, setSource] = useState('')
  const [contact, setContact] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)
  const advisories = rain?.advisories ?? []
  const [kind, ref] = source.split('|')

  const showPreview = async () => {
    setError(null)
    setSent(null)
    try {
      setPreview(await getJSON<Preview>(`/api/sms/preview?kind=${kind}&ref=${encodeURIComponent(ref)}`))
    } catch (err) {
      setPreview(null)
      setError((err as Error).message)
    }
  }
  const sendTest = async () => {
    setError(null)
    try {
      const m = await send<DemoMessage>('POST', '/api/sms/test', { contact_id: Number(contact), kind, ref })
      setPreview(m)
      setSent(`Demo message recorded for ${m.contact_name} (${m.number}). Nothing was sent.`)
      onSent()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <div className="smscompose">
      <div className="filters">
        <label className="filters__field">
          <span className="eyebrow">Message about</span>
          <select className="select" value={source} onChange={(e) => { setSource(e.target.value); setPreview(null); setSent(null) }}>
            <option value="">Choose an alert or advisory</option>
            <optgroup label="Lake alert leads (satellite)">
              {alerts.map((a) => (
                <option key={a.alert_id} value={`alert|${a.alert_id}`}>
                  {a.lake_name} {a.year}: {ALERT_KIND[a.kind] ?? a.kind}
                </option>
              ))}
            </optgroup>
            {advisories.length > 0 && (
              <optgroup label="Heavy-rain advisories (forecast)">
                {advisories.map((a) => (
                  <option key={`${a.lake_id}:${a.date}`} value={`rain|${a.lake_id}:${a.date}`}>
                    {a.name} {formatDay(a.date)}: {a.category} rain
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        {canSend && (
          <label className="filters__field">
            <span className="eyebrow">Demo contact</span>
            <select className="select" value={contact} onChange={(e) => setContact(e.target.value)}>
              <option value="">Choose a demo contact</option>
              {contacts.map((c) => <option key={c.contact_id} value={c.contact_id}>{c.name} ({c.number})</option>)}
            </select>
          </label>
        )}
      </div>
      <p className="panel__note">
        {advisories.length === 0
          ? 'No heavy-rain advisory in the saved forecast, so there is no rain message to preview.'
          : `${advisories.length} heavy-rain advisor${advisories.length === 1 ? 'y' : 'ies'} in the saved forecast.`}
      </p>
      <p className="smscompose__actions">
        <button className="btn" onClick={showPreview} disabled={!source}>Preview message</button>
        {canSend && (
          <button className="btn" onClick={sendTest} disabled={!source || !contact}>Send test (demo)</button>
        )}
      </p>
      {error && <p className="form__error" role="alert">{error}</p>}
      {sent && <p className="panel__note" role="status">{sent}</p>}
      {preview && (
        <figure className="smspreview" aria-label="Message preview">
          <figcaption className="smspreview__label">Demo mode · preview, not sent</figcaption>
          <p className="smsmsg data">{preview.text}</p>
          <p className="panel__note">{sizeLine(preview)}</p>
        </figure>
      )}
    </div>
  )
}

function ClearHistory({ count, onDone }: { count: number; onDone: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const clear = async () => {
    try {
      await send('DELETE', '/api/sms/history')
      setConfirming(false)
      onDone()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <p className="smscompose__actions">
      {confirming ? (
        <>
          <span className="panel__note">Remove all {count} demo messages? This cannot be undone.</span>
          <button className="btn" onClick={clear}>Yes, clear demo history</button>
          <button className="btn btn--quiet" onClick={() => setConfirming(false)}>Keep them</button>
        </>
      ) : (
        <button className="btn" onClick={() => setConfirming(true)}>Clear demo history</button>
      )}
      {error && <span className="form__error" role="alert">{error}</span>}
    </p>
  )
}
