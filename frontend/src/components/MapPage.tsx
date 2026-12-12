// 3D map page: the lake list mirrors the map. Picking a lake here or on the map flies the camera to it.
import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { LakeDetail } from '../lib/api'
import { sendMapCommand, sendZoomTo, useMapZoom, ZOOM_RANGE } from '../lib/mapCommands'
import { useLakePictures } from '../lib/useLakePictures'
import InfiniteMenu from './bits/InfiniteMenu'
import ScrubField from './bits/ScrubField'
import { useSelectedLake } from '../lib/selection'
import { useUploads } from '../lib/uploads'
import { hasWebGL } from '../lib/webgl'
import { LiveWeatherLayers } from './LiveWeatherLayers'
import { WeatherNow } from './WeatherNow'

export function MapPage({ lakes, error }: { lakes: LakeDetail[]; error: string | null }) {
  const [selected, setSelected] = useSelectedLake()
  const { search } = useLocation()
  const sorted = [...lakes].sort((a, b) => a.name.localeCompare(b.name))
  const current = lakes.find((lk) => lk.lake_id === selected)
  const uploads = useUploads().data ?? []
  const zoom = useMapZoom()
  const [webgl] = useState(hasWebGL) // the picture sphere is WebGL: left out when the browser has none
  const pictures = useLakePictures(lakes)
  const plates = useMemo(
    () => pictures.map((p) => ({ image: p.url, title: p.name, description: `Sentinel-2 picture, ${p.date}` })),
    [pictures],
  )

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
          Dashed light-grey outlines are user-supplied uploads ({uploads.map((u) => u.name).join(', ')}), not verified lakes
          and not measured. <Link to="/admin">Manage uploads</Link>
        </p>
      )}
      <div className="mapctl" role="group" aria-label="Map view">
        {/* Drag sideways to zoom, click to type a level, or use the arrow keys (Shift for bigger steps). */}
        <ScrubField
          label="Zoom"
          suffix=""
          value={zoom ?? ZOOM_RANGE.min}
          min={ZOOM_RANGE.min}
          max={ZOOM_RANGE.max}
          step={0.1}
          sensitivity={4}
          coarseMultiplier={10}
          rubberReach={4}
          showDelta
          accent="#43d3e6"
          chipColor="#0a1628"
          size="lg"
          disabled={zoom === null}
          onChange={sendZoomTo}
        />
        <button className="btn" onClick={() => sendMapCommand('reset')}>
          {current ? `Re-centre on ${current.name}` : 'Reset view'}
        </button>
        <button className="btn" onClick={() => sendMapCommand('cyclones')}>Show cyclones</button>
      </div>
      <LiveWeatherLayers />
      {webgl && plates.length > 0 && (
        <figure className="plates">
          {/* Each lake's newest real satellite picture. Drag to spin; press a tile or its arrow to fly there.
              The plain list below does the same for keyboard and screen-reader users. */}
          <InfiniteMenu
            items={plates}
            count={60}
            autoplay={0}
            grayscale
            dim={0.55}
            accentColor="#43d3e6"
            ariaLabel="Lake pictures: drag or use arrow keys to turn, Enter to show the lake"
            onItemClick={(_, i) => setSelected(pictures[i].lakeId)}
          />
          <figcaption className="panel__note">Newest Sentinel-2 picture of each lake. Press one to fly to it.</figcaption>
        </figure>
      )}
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
