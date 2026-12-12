// Rain forecast for each lake (add-on B1). Forecast amounts in IMD's terms, never flood predictions.
// Reading uses only the saved forecast; "Fetch new forecast" (analysts) is the one step that goes online.
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useApi } from '../../lib/api'
import { hasRole, send, useAuth } from '../../lib/auth'
import { celsius, compass, conditionsLabel, forecastStatus, formatDay, kmh, mm, pct, type WeatherView } from '../../lib/rain'
import { CyclonesSection } from '../CyclonesSection'
import { Loading } from '../Status'

export function RainPage() {
  const { user } = useAuth()
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const { data, error, loading } = useApi<WeatherView>(`/api/weather${reload ? `?r=${reload}` : ''}`, true)
  // the sidebar's Weather link opens this page at "Weather now" (#weather), Rainfall at the top
  const { hash } = useLocation()
  useEffect(() => {
    const target = hash === '#weather' ? document.getElementById('weather') : null
    const smooth = !document.documentElement.classList.contains('reduce-motion')
    if (target) target.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' })
    else document.getElementById('rain-h')?.closest('.panel')?.scrollTo({ top: 0 })
  }, [hash, data])

  const refresh = async () => {
    setBusy(true)
    setMessage(null)
    try {
      const v = await send<WeatherView>('POST', '/api/weather/refresh')
      setMessage({ ok: true, text: v.refreshed ? 'New forecast and current weather saved.' : 'The saved forecast is under 10 minutes old, so it was kept.' })
      setReload((n) => n + 1)
    } catch (e) {
      setMessage({ ok: false, text: `No new forecast: ${(e as Error).message} The saved one is unchanged.` })
    } finally {
      setBusy(false)
    }
  }

  const status = data && forecastStatus(data)
  const days = data?.forecast?.lakes[0]?.days.map((d) => d.date) ?? []
  const heavyFrom = data?.imd_bands[0]?.from_mm

  return (
    <section className="panel panel--wide panel--scroll" aria-labelledby="rain-h">
      <p className="eyebrow">Rain advisories</p>
      <h2 id="rain-h">Rain forecast for each lake</h2>
      <p className="panel__note">
        Forecast rainfall at each lake for the next seven days, put into the India Meteorological Department's 24-hour
        terms. Later days are less certain than the first ones. A heavy-rain advisory says what the forecast shows. It does not say a lake or street will flood: that
        depends on drains, inflows and water levels, which this project does not measure.
      </p>

      {loading && !data && <Loading what="the rain forecast" />}
      {error && <p className="panel__note" role="alert">Rain forecast not available: {error}</p>}

      {status && (
        <div className={`rainstatus rainstatus--${status.tone}`} role="status">
          <p className="rainstatus__title">{status.title}</p>
          <p className="rainstatus__detail data">{status.detail}</p>
        </div>
      )}

      {hasRole(user, 'analyst') ? (
        <p className="rain__fetch">
          <button className="btn" onClick={refresh} disabled={busy} aria-describedby="rain-fetch-note">
            {busy ? 'Fetching forecast…' : 'Fetch new forecast'}
          </button>
          <span id="rain-fetch-note" className="panel__note">Uses the internet once (Open-Meteo, free). Everything else works offline.</span>
        </p>
      ) : (
        data && <p className="panel__note">Analysts can fetch a new forecast.</p>
      )}
      {message && <p className={message.ok ? 'panel__note' : 'form__error'} role={message.ok ? 'status' : 'alert'}>{message.text}</p>}

      {data?.forecast && <WeatherNowTable view={data} />}

      {data?.forecast && (
        <>
          <h3 className="subhead">Heavy-rain advisories</h3>
          {data.advisories.length === 0 ? (
            <p className="panel__note">
              No lake has heavy rain in this forecast ({heavyFrom} mm or more in a day, IMD's threshold for “heavy”).
            </p>
          ) : (
            <ul className="alertlist" aria-label="Heavy-rain advisories">
              {data.advisories.map((a) => (
                <li key={`${a.lake_id}-${a.date}`} className="alertlist__item">
                  <p className="alertlist__head">
                    <strong>{a.name}</strong>
                    <span className="data">{formatDay(a.date)}</span>
                    <span className="chip chip--alert">{a.category} rain forecast</span>
                  </p>
                  <p className="alertlist__msg data">
                    {mm(a.rain_mm)} forecast for the day · chance of rain {pct(a.chance_pct)}
                  </p>
                  <p className="panel__note">Forecast advisory, not an official warning. Check IMD and KSNDMC below.</p>
                </li>
              ))}
            </ul>
          )}

          <h3 className="subhead">Every lake, next seven days</h3>
          <div className="tablewrap" tabIndex={0} role="region" aria-label="Rain forecast table">
            <table className="datatable">
              <caption className="sr-only">Forecast rainfall per day and highest chance of rain, for each lake</caption>
              <thead>
                <tr>
                  <th scope="col">Lake</th>
                  {days.map((d) => <th key={d} scope="col">{formatDay(d)}</th>)}
                </tr>
              </thead>
              <tbody>
                {data.forecast.lakes.map((l) => (
                  <tr key={l.lake_id}>
                    <th scope="row">{l.name}</th>
                    {l.days.map((d) => (
                      <td key={d.date} className="data">
                        {mm(d.rain_mm)} <span className="panel__note">· {pct(d.chance_pct)}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="panel__note">
            Amount: total for the calendar day in India time (IMD counts 8:30 am to 8:30 am). Chance: the day's highest
            hourly chance of rain, the forecast's own confidence. Each value is for the weather model's grid point
            nearest the lake (several kilometres wide), so neighbouring lakes often share a value.
          </p>
          <p className="panel__note">
            Area: Bengaluru study area, one point per lake. Source: {data.forecast.source}.{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a>{' '}
            (CC BY 4.0). Categories: {data.imd_reference}.
          </p>
        </>
      )}

      <CyclonesSection />

      {data && (
        <>
          <h3 className="subhead">Official warnings</h3>
          <p className="panel__note">
            This app never issues or copies official warnings. Check these before acting on any rain forecast:
          </p>
          <ul className="rain__official">
            {data.official_sources.map((s) => (
              <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

function WeatherNowTable({ view }: { view: WeatherView }) {
  const lakes = view.forecast!.lakes.filter((l) => l.now)
  const first = lakes[0]?.now
  return (
    <>
      <h3 className="subhead" id="weather" tabIndex={-1}>Weather now at each lake</h3>
      {!first ? (
        <p className="panel__note">This saved forecast has no current weather. Fetch a new forecast to add it.</p>
      ) : (
        <>
          <p className="panel__note">{conditionsLabel(view, first)}.</p>
          <div className="tablewrap" tabIndex={0} role="region" aria-label="Current weather table">
            <table className="datatable">
              <caption className="sr-only">Current weather at each lake</caption>
              <thead>
                <tr>
                  <th scope="col">Lake</th>
                  <th scope="col">Conditions</th>
                  <th scope="col">Temperature</th>
                  <th scope="col">Humidity</th>
                  <th scope="col">Rain, last 15 min</th>
                  <th scope="col">Wind</th>
                </tr>
              </thead>
              <tbody>
                {lakes.map(({ lake_id, name, now: c }) => (
                  <tr key={lake_id}>
                    <th scope="row">{name}</th>
                    <td>{c!.condition ?? '—'}</td>
                    <td className="data">{celsius(c!.temp_c)} <span className="panel__note">· feels {celsius(c!.feels_c)}</span></td>
                    <td className="data">{pct(c!.humidity_pct)}</td>
                    <td className="data">{mm(c!.rain_mm)}</td>
                    <td className="data">{kmh(c!.wind_kmh)} {compass(c!.wind_from_deg)} <span className="panel__note">· gusts {kmh(c!.gust_kmh)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="panel__note">
            Weather-model values for the grid point nearest each lake, updated by Open-Meteo every 15 minutes; not a
            weather-station reading. Wind is given as the direction it blows from.
          </p>
        </>
      )}
    </>
  )
}
