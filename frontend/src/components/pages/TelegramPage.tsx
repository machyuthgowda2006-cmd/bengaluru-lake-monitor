// Telegram alerts: real messages to the owner's own Telegram chat (free Telegram Bot API).
// The bot token is entered on the laptop with `python -m app.manage telegram-setup`; the web app never sees it.
import { useState } from 'react'
import { getJSON, useApi, type Alert } from '../../lib/api'
import { hasRole, send, useAuth } from '../../lib/auth'
import { ALERT_KIND } from '../../lib/labels'
import { formatDay, formatIST, type WeatherView } from '../../lib/rain'
import { Loading } from '../Status'

interface Status { configured: boolean; chat_name: string | null; problem: string | null }
interface Sent { message_id: number; kind: 'alert' | 'rain' | 'test'; ref: string; text: string; sent_by: string; sent_at: string }

const KIND_TEXT: Record<Sent['kind'], string> = { alert: 'Lake alert lead', rain: 'Heavy-rain advisory', test: 'Test message' }
const SETUP = 'cd backend; ..\\.venv\\Scripts\\python.exe -m app.manage telegram-setup'

export function TelegramPage() {
  const { user } = useAuth()
  const analyst = hasRole(user, 'analyst')
  const [tick, setTick] = useState(0)
  const status = useApi<Status>(analyst ? `/api/telegram/status?r=${tick}` : null, true)
  const history = useApi<Sent[]>(analyst ? `/api/telegram/history?r=${tick}` : null, true)
  const reload = () => setTick((n) => n + 1)

  return (
    <section className="panel panel--wide panel--scroll" aria-labelledby="tg-h">
      <p className="eyebrow">Telegram alerts</p>
      <h2 id="tg-h">Alerts on your phone</h2>
      <p className="panel__note">
        Sends a lake alert lead or a heavy-rain advisory to your own Telegram chat, for free. Messages say what they
        are: a satellite lead to check, not proof of encroachment; a forecast, not an official warning. No phone
        number is used or stored.
      </p>
      {!analyst ? (
        <p className="panel__note">Sign in as an analyst or admin to send Telegram alerts.</p>
      ) : (
        <>
          <h3 className="subhead">Connection</h3>
          {status.loading && !status.data && <Loading what="the Telegram connection" />}
          {status.error && <p className="form__error" role="alert">Status not available: {status.error}</p>}
          {status.data && (status.data.configured ? (
            <p className="panel__note" role="status">Connected: messages go to <strong>{status.data.chat_name}</strong>.</p>
          ) : (
            <div className="tgsetup">
              <p className="panel__note" role="status">
                Not set up yet.{status.data.problem ? ` ${status.data.problem}` : ''}
              </p>
              <ol className="tgsetup__steps">
                <li>In Telegram, message <span className="data">@BotFather</span>, send <span className="data">/newbot</span> and follow its steps. It gives you a bot token.</li>
                <li>On this laptop, in the project folder, run: <code className="data">{SETUP}</code></li>
                <li>Paste the token when asked (it stays hidden), then press Start in your new bot's chat.</li>
              </ol>
            </div>
          ))}
          {status.data?.configured && (
            <>
              <TestButton onDone={reload} />
              <h3 className="subhead">Send an alert</h3>
              <Compose onSent={reload} />
            </>
          )}

          <h3 className="subhead">Sent to Telegram</h3>
          {history.loading && !history.data && <Loading what="sent messages" />}
          {history.error && <p className="form__error" role="alert">History not available: {history.error}</p>}
          {history.data && history.data.length === 0 && <p className="panel__note">Nothing sent yet.</p>}
          {history.data && history.data.length > 0 && (
            <ul className="alertlist" aria-label="Messages sent to Telegram">
              {history.data.map((m) => (
                <li key={m.message_id} className="alertlist__item">
                  <p className="alertlist__head"><strong>{KIND_TEXT[m.kind]}</strong> <span className="chip">Sent</span></p>
                  <p className="smsmsg data">{m.text}</p>
                  <p className="panel__note">{formatIST(m.sent_at)} · by {m.sent_by}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function useSend(onDone: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const run = async (path: string, body?: unknown) => {
    setBusy(true)
    setError(null)
    setOk(null)
    try {
      await send<Sent>('POST', path, body)
      setOk('Sent. It should arrive in your Telegram chat in a few seconds.')
      onDone()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, ok, run, clear: () => { setError(null); setOk(null) } }
}

function TestButton({ onDone }: { onDone: () => void }) {
  const s = useSend(onDone)
  return (
    <>
      <p className="smscompose__actions">
        <button className="btn" onClick={() => s.run('/api/telegram/test')} disabled={s.busy}>
          {s.busy ? 'Sending…' : 'Send test message'}
        </button>
      </p>
      {s.error && <p className="form__error" role="alert">{s.error}</p>}
      {s.ok && <p className="panel__note" role="status">{s.ok}</p>}
    </>
  )
}

function Compose({ onSent }: { onSent: () => void }) {
  const alerts = useApi<Alert[]>('/api/alerts?method=unet_v2')
  const rain = useApi<WeatherView>('/api/weather')
  const [source, setSource] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const s = useSend(onSent)
  const [kind, ref] = source.split('|')
  const advisories = rain.data?.advisories ?? []

  const choose = async (value: string) => {
    setSource(value)
    setPreview(null)
    setPreviewError(null)
    s.clear()
    if (!value) return
    const [k, r] = value.split('|')
    try {
      setPreview((await getJSON<{ text: string }>(`/api/telegram/preview?kind=${k}&ref=${encodeURIComponent(r)}`)).text)
    } catch (err) {
      setPreviewError((err as Error).message)
    }
  }

  return (
    <div className="smscompose">
      <div className="filters">
        <label className="filters__field">
          <span className="eyebrow">Message about</span>
          <select className="select" value={source} onChange={(e) => choose(e.target.value)}>
            <option value="">Choose an alert or advisory</option>
            <optgroup label="Lake alert leads (satellite)">
              {(alerts.data ?? []).filter((a) => a.status !== 'DISMISSED').map((a) => (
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
      </div>
      {alerts.error && <p className="form__error" role="alert">Alerts not available: {alerts.error}</p>}
      <p className="panel__note">
        {advisories.length === 0
          ? 'No heavy-rain advisory in the saved forecast, so only lake alerts can be sent.'
          : `${advisories.length} heavy-rain advisor${advisories.length === 1 ? 'y' : 'ies'} in the saved forecast.`}
      </p>
      {previewError && <p className="form__error" role="alert">{previewError}</p>}
      {preview && (
        <figure className="smspreview" aria-label="Message preview">
          <figcaption className="smspreview__label">This exact text will be sent</figcaption>
          <p className="smsmsg data">{preview}</p>
        </figure>
      )}
      <p className="smscompose__actions">
        <button className="btn" onClick={() => s.run('/api/telegram/send', { kind, ref })} disabled={!preview || s.busy}>
          {s.busy ? 'Sending…' : 'Send to Telegram'}
        </button>
      </p>
      {s.error && <p className="form__error" role="alert">{s.error}</p>}
      {s.ok && <p className="panel__note" role="status">{s.ok}</p>}
    </div>
  )
}
