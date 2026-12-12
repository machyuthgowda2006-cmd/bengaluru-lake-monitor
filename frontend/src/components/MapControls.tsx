// Controls on the map frame: where you are (lake and coordinates), 2D / 3D, map layers, zoom, re-centre,
// and a scale bar. Each is a keyboard-reachable button that steers the one shared map.
import { useEffect, useRef, useState } from 'react'
import { Crosshair, Layers, MapPin, Minus, Plus } from 'lucide-react'
import type { LakeDetail } from '../lib/api'
import {
  MAP_LAYERS, sendMapCommand, setMapLayer, useMapLayers, useMapPitch, useMapZoom,
} from '../lib/mapCommands'
import { metresPerPixel, scaleBar } from '../lib/mapView'

const CITY = { lat: 12.97, lon: 77.62 } // the study area's centre, when no lake is chosen

export function MapControls({ lake }: { lake?: LakeDetail }) {
  const zoom = useMapZoom()
  const pitch = useMapPitch()
  const layers = useMapLayers()
  const [layersOpen, setLayersOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const threeD = (pitch ?? 0) > 5
  const lat = lake?.centroid_lat ?? CITY.lat
  const lon = lake?.centroid_lon ?? CITY.lon
  const bar = zoom == null ? null : scaleBar(metresPerPixel({ center: [lon, lat], zoom, pitch: 0, bearing: 0 }), 110)

  useEffect(() => {
    if (!layersOpen) return
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setLayersOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setLayersOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [layersOpen])

  return (
    <div className="mapui">
      <p className="mapui__where">
        <MapPin size={15} strokeWidth={1.75} aria-hidden="true" />
        <span>{lake ? lake.name : 'Bengaluru study area'}</span>
        <span className="data mapui__coords">
          {lat.toFixed(4)}° N, {lon.toFixed(4)}° E
        </span>
      </p>

      <div className="mapui__tools" ref={box}>
        <div className="mapui__seg" role="group" aria-label="Map view">
          <button type="button" aria-pressed={!threeD} onClick={() => sendMapCommand('view2d')}>2D</button>
          <button type="button" aria-pressed={threeD} onClick={() => sendMapCommand('view3d')}>3D</button>
        </div>
        <button
          type="button"
          className="mapui__btn"
          aria-expanded={layersOpen}
          aria-controls="map-layers"
          onClick={() => setLayersOpen((o) => !o)}
        >
          <Layers size={17} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Map layers</span>
        </button>
        <fieldset id="map-layers" className="mapui__layers" hidden={!layersOpen}>
          <legend className="eyebrow">Map layers</legend>
          {MAP_LAYERS.map((l) => (
            <label key={l.id}>
              <input type="checkbox" checked={layers[l.id]} onChange={(e) => setMapLayer(l.id, e.target.checked)} />
              {l.label}
            </label>
          ))}
        </fieldset>
      </div>

      <div className="mapui__zoom" role="group" aria-label="Zoom">
        <button type="button" className="mapui__btn" onClick={() => sendMapCommand('zoomIn')}>
          <Plus size={17} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Zoom in</span>
        </button>
        <button type="button" className="mapui__btn" onClick={() => sendMapCommand('zoomOut')}>
          <Minus size={17} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Zoom out</span>
        </button>
        <button type="button" className="mapui__btn" onClick={() => sendMapCommand('reset')}>
          <Crosshair size={17} strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only">Re-centre map</span>
        </button>
      </div>

      {bar && (
        <div className="mapui__scale" aria-label={`Scale: ${bar.label}`} role="img">
          <span className="mapui__scale-bar" style={{ width: bar.px }} />
          <span className="mapui__scale-labels data" style={{ width: bar.px }}>
            <span>0</span>
            <span>{bar.halfLabel}</span>
            <span>{bar.label}</span>
          </span>
        </div>
      )}
    </div>
  )
}
