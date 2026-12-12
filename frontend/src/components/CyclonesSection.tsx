// Cyclones near India from GDACS's saved list. GDACS's words are shown as GDACS's; the app adds only the distance.
import { useEffect, useState } from 'react'
import { useApi } from '../lib/api'
import { hasRole, send, useAuth } from '../lib/auth'
import { publishCyclones, stormDates, type CycloneView } from '../lib/cyclones'
import { sendMapCommand } from '../lib/mapCommands'
import { formatAge, formatIST } from '../lib/rain'
import { Loading } from './Status'

export function CyclonesSection() {
  const { user } = useAuth()
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const { data, error, loading } = useApi<CycloneView>(`/api/cyclones${reload ? `?r=${reload}` : ''}`, true)
  useEffect(() => {
    if (data) publishCyclones(data) // the map draws the same list
  }, [data])

  const check = async () => {
    setBusy(true)
    setMessage(null)
    try {
      const v = await send<CycloneView>('POST', '/api/cyclones/refresh')
      setMessage({ ok: true, text: v.refreshed ? 'Cyclone list updated from GDACS.' : 'The saved list is under 10 minutes old, so it was kept.' })
      setReload((n) => n + 1)
    } catch (e) {
      setMessage({ ok: false, text: `No new cyclone list: ${(e as Error).message} The saved one is unchanged.` })
    } finally {
      setBusy(false)
    }
  }

  const saved = data?.saved
  const storms = saved?.storms ?? []
  const active = storms.filter((s) => s.active)
  return (
    <>
      <h3 className="subhead" id="cyclones-h">Cyclones near India</h3>
      <p className="panel__note">
        Tropical cyclones in the Arabian Sea and Bay of Bengal, as listed by GDACS. Most never reach Bengaluru, which is
        inland; distance alone does not say what a storm will do here.
      </p>
      {loading && !data && <Loading what="the cyclone list" />}
      {error && <p className="panel__note" role="alert">Cyclone list not available: {error}</p>}
      {data && (
        <div className={`rainstatus rainstatus--${!saved ? 'none' : data.is_current ? 'current' : 'saved'}`} role="status" aria-label="Cyclone list status">
          <p className="rainstatus__title">
            {!saved ? 'No cyclone list saved yet' : data.is_current ? 'Current cyclone list' : 'Saved cyclone list, not current'}
          </p>
          <p className="rainstatus__detail data">
            {!saved
              ? 'An analyst can check GDACS with “Check for cyclones” while online.'
              : `Checked ${formatIST(saved.fetched_at)} (${formatAge(data.age_minutes ?? 0)}).` +
                (data.is_current ? '' : ` Older than ${data.current_for_hours} hours: storms may have formed or ended since.`)}
          </p>
        </div>
      )}
      {hasRole(user, 'analyst') && (
        <p className="rain__fetch">
          <button className="btn" onClick={check} disabled={busy} aria-describedby="cyclone-fetch-note">
            {busy ? 'Checking GDACS…' : 'Check for cyclones'}
          </button>
          <span id="cyclone-fetch-note" className="panel__note">Uses the internet once (GDACS, free).</span>
        </p>
      )}
      {message && <p className={message.ok ? 'panel__note' : 'form__error'} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}

      {saved && (
        <>
          <p className="panel__note">
            {active.length === 0
              ? `No active cyclone in the North Indian Ocean when checked. ${storms.length} recent storm${storms.length === 1 ? '' : 's'} listed below.`
              : `${active.length} active cyclone${active.length === 1 ? '' : 's'} in the North Indian Ocean when checked.`}
          </p>
          {storms.length > 0 && (
            <>
              <p className="smscompose__actions">
                <button className="btn" onClick={() => sendMapCommand('cyclones')}>Show cyclones on map</button>
              </p>
              <ul className="alertlist" aria-label="Cyclones near India">
                {storms.map((s) => (
                  <li key={s.event_id} className="alertlist__item">
                    <p className="alertlist__head">
                      <strong>{s.name}</strong>
                      <span className="data">{stormDates(s)}</span>
                      <span className={`chip ${s.active ? 'chip--alert' : ''}`}>{s.active ? 'Active when checked' : 'Not active'}</span>
                      {s.alert_level && <span className={`chip chip--gdacs-${s.alert_level.toLowerCase()}`}>GDACS {s.alert_level} alert</span>}
                    </p>
                    {s.severity_text && <p className="alertlist__msg data">GDACS: “{s.severity_text}”</p>}
                    <p className="panel__note">
                      {s.countries ? `Countries: ${s.countries}. ` : ''}
                      {s.track.length > 0
                        ? `Track came within about ${s.closest_km.toLocaleString('en-IN')} km of the study area.`
                        : `No track from GDACS${s.track_problem ? ` (${s.track_problem})` : ''}; its marked point is about ${s.closest_km.toLocaleString('en-IN')} km from the study area.`}{' '}
                      <a href={s.report_url} target="_blank" rel="noreferrer">GDACS report for {s.name}</a>
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="panel__note">
            Area: North Indian Ocean (40–100° E, 5° S–30° N) and storms GDACS lists for India. Alert levels and wind text
            are GDACS's own, shown word for word. Distance: closest point of the GDACS track to the lakes' centre,
            worked out by this app. Map: dashed lines are tracks, dots are GDACS's marked point for each storm.
          </p>
          <p className="panel__note">
            Source: <a href={data.source_site} target="_blank" rel="noreferrer">{data.source}</a>. {data.terms}
          </p>
        </>
      )}
      {data && (
        <>
          <p className="panel__note">Official cyclone warnings:</p>
          <ul className="rain__official" aria-label="Official cyclone warnings">
            {data.official_sources.map((s) => (
              <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
