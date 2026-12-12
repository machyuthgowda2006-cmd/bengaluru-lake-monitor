// 3D map page: the lake list mirrors the map. Picking a lake here or on the map flies the camera to it.
import { Link, useLocation } from 'react-router-dom'
import type { LakeDetail } from '../lib/api'
import { sendMapCommand } from '../lib/mapCommands'
import { useSelectedLake } from '../lib/selection'
import { useUploads } from '../lib/uploads'
import { LiveWeatherLayers } from './LiveWeatherLayers'
import { WeatherNow } from './WeatherNow'

export function MapPage({ lakes, error }: { lakes: LakeDetail[]; error: string | null }) {
  const [selected, setSelected] = useSelectedLake()
  const { search } = useLocation()
  const sorted = [...lakes].sort((a, b) => a.name.localeCompare(b.name))
  const current = lakes.find((lk) => lk.lake_id === selected)
  const uploads = useUploads().data ?? []

  return (
    <section className="panel panel--scroll" aria-labelledby="map-h">
      <p className="eyebrow">3D map</p>
      <h2 id="map-h">{current ? current.name : 'Pick a lake'}</h2>
      {error && <p className="panel__note">Lake data not available: {error}</p>}
      {current ? (
        <div className="maphead">
          <p className="panel__note data">
            {current.mapped_ha.toFixed(1)} ha mapped · open water {current.latest_water_ha?.toFixed(1) ?? 'n/a'} ha in{' '}
            {current.latest_year ?? 'n/a'}
          </p>
          <WeatherNow lakeId={current.lake_id} />
          <div className="maphead__actions">
            <Link className="btn btn--primary" to={{ pathname: '/lakes', search }}>
              Open in Lake explorer
            </Link>
            <button className="btn" onClick={() => setSelected(null)}>
              Back to whole city
            </button>
          </div>
        </div>
      ) : (
        <p className="panel__note">Click a lake on the map, or choose one below. Drag to orbit, scroll to zoom.</p>
      )}
      {uploads.length > 0 && (
        <p className="panel__note">
          Dashed pink outlines are user-supplied uploads ({uploads.map((u) => u.name).join(', ')}), not verified lakes
          and not measured. <Link to="/admin">Manage uploads</Link>
        </p>
      )}
      <div className="mapctl" role="group" aria-label="Map view">
        <button className="btn" onClick={() => sendMapCommand('zoomIn')}>Zoom in</button>
        <button className="btn" onClick={() => sendMapCommand('zoomOut')}>Zoom out</button>
        <button className="btn" onClick={() => sendMapCommand('reset')}>
          {current ? `Re-centre on ${current.name}` : 'Reset view'}
        </button>
        <button className="btn" onClick={() => sendMapCommand('cyclones')}>Show cyclones</button>
      </div>
      <LiveWeatherLayers />
      <ul className="lakelist" aria-label="Lakes">
        {sorted.map((lk) => (
          <li key={lk.lake_id}>
            <button
              className={`lakelist__btn ${lk.lake_id === selected ? 'is-active' : ''}`}
              aria-pressed={lk.lake_id === selected}
              onClick={() => setSelected(lk.lake_id)}
            >
              <span>{lk.name}</span>
              <span className="data lakelist__ha">{lk.mapped_ha.toFixed(0)} ha</span>
              {lk.open_alerts > 0 && (
                <span className="chip chip--alert" title="Alerts from both methods that still need a ground check">
                  {lk.open_alerts} to check
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
