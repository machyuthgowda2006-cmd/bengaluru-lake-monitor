// Switches for the live rain radar and cloud layers on the 3D map. The map itself is hidden from
// screen readers, so everything it shows (time, age, colours, credit) is written out here too.
import { liveLabel, type LiveKind } from '../lib/liveLayers'
import { setLiveLayer, useLiveLayers, useMinuteClock } from '../lib/useLiveLayers'

const NAMES: Record<LiveKind, string> = { radar: 'Rain radar', clouds: 'Clouds' }

// RainViewer colour scheme 2 ("Universal Blue"), from RainViewer's published colour table.
const RADAR_KEY = [
  { hex: '#cec087', dbz: 10 }, { hex: '#00a3e0', dbz: 20 }, { hex: '#005588', dbz: 30 },
  { hex: '#ffaa00', dbz: 40 }, { hex: '#c10000', dbz: 50 }, { hex: '#ff77ff', dbz: 60 },
]

export function LiveWeatherLayers() {
  const live = useLiveLayers()
  const now = useMinuteClock()

  return (
    <section className="livewx" aria-labelledby="livewx-h">
      <h3 id="livewx-h">Live weather on the map</h3>
      <p className="panel__note">Needs internet. Pictures load straight from the services below and are never saved.</p>
      <div className="mapctl" role="group" aria-label="Live weather layers">
        {(['radar', 'clouds'] as LiveKind[]).map((kind) => (
          <button key={kind} className="btn" aria-pressed={live[kind].on} onClick={() => setLiveLayer(kind, !live[kind].on)}>
            {NAMES[kind]}: {live[kind].on ? 'on' : 'off'}
          </button>
        ))}
      </div>

      {(['radar', 'clouds'] as LiveKind[]).map((kind) => {
        const s = live[kind]
        if (!s.on) return null
        return (
          <div key={kind} className="livewx__layer" role="status" aria-label={`${NAMES[kind]} status`}>
            {s.status === 'loading' && <p className="panel__note">Loading {NAMES[kind].toLowerCase()}…</p>}
            {s.status === 'failed' && <p className="panel__note">{NAMES[kind]} not shown. {s.problem}</p>}
            {s.status === 'ready' && s.layer && (
              <>
                <p className="data">{liveLabel(s.layer, now)}</p>
                {kind === 'radar' ? <RadarKey /> : <CloudKey />}
                <p className="livewx__credit">
                  <a href={s.layer.credit.url} target="_blank" rel="noreferrer">{s.layer.credit.text}</a>
                </p>
              </>
            )}
          </div>
        )
      })}
    </section>
  )
}

function RadarKey() {
  return (
    <>
      <ul className="livewx__key" aria-label="Rain radar colours, weak to strong">
        {RADAR_KEY.map((k) => (
          <li key={k.dbz}><i className="swatch" style={{ background: k.hex }} aria-hidden="true" />{k.dbz} dBZ</li>
        ))}
      </ul>
      <p className="panel__note">
        Colours show how strongly rain reflects the radar: left is light, right is heavy. No colour means no rain was
        seen, or no radar covers that spot. The map shows no detail finer than about 1 km, and rain here says nothing about flooding.
      </p>
    </>
  )
}

function CloudKey() {
  return (
    <p className="panel__note">
      Infrared picture from a weather satellite. Grey is warmer: low cloud or the ground. Colours are cold, high cloud
      tops; the brightest are the coldest and are often storm clouds. Clouds are not the same as rain. Far west over the
      Arabian Sea is the edge of the satellite's view, where the picture is less clear.
    </p>
  )
}
