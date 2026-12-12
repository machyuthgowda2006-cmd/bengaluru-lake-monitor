// The real, grounded map after the opening flight (add-on A2): an offline OpenStreetMap street map, tilted
// in 3D, with the year's Sentinel-2 image and U-Net class colours laid on the ground at their true place,
// the 16 lake outlines, uploaded outlines (dashed) and India's official state boundaries.
// During the last part of the flight it follows the 3D camera exactly and fades in over the globe.
import { addProtocol, Map as MapLibre, Marker, setWorkerUrl, type GeoJSONSource, type ImageSource, type LngLatBoundsLike } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { Feature, FeatureCollection, Geometry } from 'geojson' // types from @types/geojson, which maplibre-gl ships
import { Protocol } from 'pmtiles'
import { useEffect, useRef, useState } from 'react'
import type { CityMeta, LakeDetail } from '../../lib/api'
import { useCyclones, type Storm } from '../../lib/cyclones'
import { introCamera } from '../../lib/introCamera'
import Crosshair from '../bits/Crosshair'
import type { LiveKind } from '../../lib/liveLayers'
import { useLiveLayers } from '../../lib/useLiveLayers'
import { getMapFrame, getMapLayers, mapCommands, reportMapPitch, reportMapZoom, type MapCommand, type MapLayer } from '../../lib/mapCommands'
import { colourClassMap, mapStyle, BASEMAP, UNDER_LABELS } from '../../lib/mapStyle'
import { framePadding, MAP_FOV, poseToMapView } from '../../lib/mapView'
import { useUploads } from '../../lib/uploads'
import { utmToLonLat } from '../../lib/utm'

setWorkerUrl(workerUrl) // bundling moves the library away from its worker file, so say where it is
const pmtiles = new Protocol()
addProtocol('pmtiles', pmtiles.tile)

const CITY_TILT = 42
const LAKE_TILT = 35
const FLY_MS = 1800
const HANDOFF = [0.8, 0.95] // part of the flight over which the map fades in over the globe

interface Props {
  city: CityMeta
  lakes: LakeDetail[]
  year: number
  selected: string | null
  onPickLake: (lakeId: string) => void
  /** true while the 3D flight is still running: follow its camera, no input */
  handoff: boolean
  reducedMotion: boolean
  /** the map could not start or lost its graphics context: show the static image instead */
  onFail: () => void
}

type Ring = [number, number][]
const smooth = (a: number, b: number, t: number) => {
  const x = Math.min(Math.max((t - a) / (b - a), 0), 1)
  return x * x * (3 - 2 * x)
}

/** Image corners (top-left, top-right, bottom-right, bottom-left): the image is on the UTM grid, not north-up. */
function imageCorners(city: CityMeta): [[number, number], [number, number], [number, number], [number, number]] {
  const [x0, y0, x1, y1] = city.utm_bounds
  return [utmToLonLat(x0, y1), utmToLonLat(x1, y1), utmToLonLat(x1, y0), utmToLonLat(x0, y0)]
}

function lakeBounds(lake: LakeDetail): LngLatBoundsLike {
  const pts = (lake.geometry.coordinates as Ring[][] | Ring[][][]).flat(lake.geometry.type === 'MultiPolygon' ? 2 : 1) as Ring
  const lons = pts.map((p) => p[0])
  const lats = pts.map((p) => p[1])
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)]
}

// GDACS storm tracks and points. Colour is GDACS's own alert level; past storms are thinner and faint.
const stormsGeoJSON = (storms: Storm[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features: storms.flatMap((s): Feature[] => {
    const properties = { level: s.alert_level ?? '', active: s.active }
    return [
      ...s.track.map((line): Feature => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: line } })),
      { type: 'Feature', properties, geometry: { type: 'Point', coordinates: s.point } },
    ]
  }),
})

/** Every storm and the study area in view; India's coasts when there is no storm. */
function stormBounds(storms: Storm[], city: CityMeta): LngLatBoundsLike {
  const pts = storms.flatMap((s) => [s.point, ...s.track.flat()])
  if (!pts.length) return [68, 6, 98, 30]
  const [w, s, e, n] = city.bounds_ll as [number, number, number, number]
  const lons = [...pts.map((p) => p[0]), w, e]
  const lats = [...pts.map((p) => p[1]), s, n]
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)]
}

const lakesGeoJSON = (lakes: LakeDetail[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features: lakes.map((lk) => ({
    type: 'Feature',
    properties: { lake_id: lk.lake_id, name: lk.name },
    geometry: lk.geometry as Geometry,
  })),
})

/** Map padding: the visible map frame, minus the page panel over it (see framePadding). */
function freeArea() {
  const box = (sel: string) => document.querySelector(sel)?.getBoundingClientRect()
  return framePadding({ w: window.innerWidth, h: window.innerHeight }, getMapFrame() ?? undefined, box('.stage .panel'), box('.legend'))
}

/** The point at the centre of the visible map frame, so zoom buttons zoom into what is in view. */
function frameCentre(map: MapLibre) {
  const f = getMapFrame()
  if (!f) return undefined
  return map.unproject([(f.left + f.right) / 2, (f.top + f.bottom) / 2])
}

/** Map layers behind each switch in the frame's layer menu. */
const LAYER_IDS: Record<MapLayer, string[]> = {
  satellite: ['study-rgb'],
  classes: ['study-class'],
  buildings: ['buildings-3d'],
  outlines: ['lake-glow', 'lake-line'],
}
function applyLayers(map: MapLibre) {
  const on = getMapLayers()
  for (const [key, ids] of Object.entries(LAYER_IDS) as [MapLayer, string[]][])
    for (const id of ids) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on[key] ? 'visible' : 'none')
}

function label(text: string, selected: boolean) {
  const outer = document.createElement('div')
  const span = document.createElement('span')
  span.className = `maplabel ${selected ? 'maplabel--selected' : ''}`
  span.textContent = text
  outer.append(span)
  return outer
}

export default function GeoMap(props: Props) {
  const { city, lakes, year, selected, handoff, reducedMotion } = props
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibre | null>(null)
  const [ready, setReady] = useState(false)
  const latest = useRef(props)
  latest.current = props
  const stormsRef = useRef<Storm[]>([]) // the saved cyclone list, for the "Show cyclones" command

  // Create the map once. During the flight it starts exactly where the 3D camera is.
  useEffect(() => {
    const el = box.current!
    const pose = introCamera.pose
    let map: MapLibre
    try {
      map = new MapLibre({
        container: el,
        style: mapStyle(location.origin),
        attributionControl: false, // the credit line is in the legend, outside the hidden map
        keyboard: false, // the panel's Zoom / Re-centre buttons are the keyboard controls
        maxPitch: 70,
        fadeDuration: reducedMotion ? 0 : 300,
        ...(handoff && pose
          ? poseToMapView(pose, el.clientHeight)
          : { bounds: city.bounds_ll as LngLatBoundsLike, fitBoundsOptions: { padding: freeArea(), pitch: CITY_TILT } }),
      })
    } catch (e) {
      console.warn('Street map could not start; showing the static image.', e)
      latest.current.onFail()
      return
    }
    map.setVerticalFieldOfView(MAP_FOV)
    map.getCanvas().tabIndex = -1 // the map is decorative for assistive tech; its content is in the panels
    map.on('webglcontextlost', () => latest.current.onFail())
    map.on('load', () => {
      addOverlays(map, latest.current)
      applyLayers(map)
      setReady(true)
    })
    mapRef.current = map
    // Tell the panel's zoom field where the map is after every zoom (wheel, pinch, buttons or the field).
    map.on('zoomend', () => reportMapZoom(map.getZoom()))
    map.on('pitchend', () => reportMapPitch(map.getPitch()))
    reportMapPitch(map.getPitch())
    return () => {
      mapRef.current = null
      map.remove()
    }
  }, [])

  // Hand-off: copy the 3D camera every frame and fade in over the globe once the map has drawn.
  useEffect(() => {
    const map = mapRef.current
    if (!handoff || !map) return
    let raf = 0
    const step = () => {
      const pose = introCamera.pose
      if (pose) map.jumpTo(poseToMapView(pose, map.getContainer().clientHeight))
      box.current!.style.opacity = String(ready ? smooth(HANDOFF[0], HANDOFF[1], introCamera.t) : 0)
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(raf)
      box.current?.style.removeProperty('opacity') // the class takes over (shown, or fading in after a skip)
    }
  }, [handoff, ready])

  // Rest on the selected lake, or the whole study area, framed in the screen area the panels leave free.
  const fly = (lakeId: string | null, ms: number) => {
    const map = mapRef.current
    if (!map) return
    const lake = lakeId ? latest.current.lakes.find((lk) => lk.lake_id === lakeId) : undefined
    const bounds = lake ? lakeBounds(lake) : (city.bounds_ll as LngLatBoundsLike)
    map.fitBounds(bounds, {
      padding: freeArea(),
      pitch: lake ? LAKE_TILT : CITY_TILT,
      bearing: 0,
      maxZoom: 16,
      duration: latest.current.reducedMotion ? 0 : ms,
      essential: false,
    })
  }
  useEffect(() => {
    if (ready && !handoff) fly(selected, FLY_MS)
  }, [ready, handoff, selected, lakes.length])

  // Zoom / re-centre from the panel buttons (keyboard-reachable equivalents of scroll and drag).
  useEffect(() => {
    const on = (e: Event) => {
      const map = mapRef.current
      if (!map || latest.current.handoff) return
      const cmd = (e as CustomEvent<MapCommand>).detail
      const duration = latest.current.reducedMotion ? 0 : 450
      const around = frameCentre(map)
      if (cmd === 'zoomIn') map.zoomTo(map.getZoom() + 1, { duration, around })
      else if (cmd === 'zoomOut') map.zoomTo(map.getZoom() - 1, { duration, around })
      else if (cmd === 'view2d' || cmd === 'view3d') {
        const tilt = latest.current.selected ? LAKE_TILT : CITY_TILT
        map.easeTo({ pitch: cmd === 'view2d' ? 0 : tilt, duration: latest.current.reducedMotion ? 0 : 700, around })
      }
      else if (cmd === 'cyclones')
        map.fitBounds(stormBounds(stormsRef.current, latest.current.city), {
          padding: freeArea(), pitch: 0, bearing: 0, duration: latest.current.reducedMotion ? 0 : FLY_MS, essential: false,
        })
      else fly(latest.current.selected, FLY_MS * 0.6)
    }
    // The panel's zoom field asks for an exact zoom level; it moves in small steps, so no easing.
    const onZoomTo = (e: Event) => {
      const map = mapRef.current
      if (!map || latest.current.handoff) return
      map.jumpTo({ zoom: (e as CustomEvent<number>).detail })
    }
    // Layer switches; and a moved or resized map frame (another page, a resized window) re-frames the lake.
    const onLayers = () => mapRef.current && applyLayers(mapRef.current)
    let refit = 0
    const onFrame = () => {
      clearTimeout(refit)
      refit = window.setTimeout(() => {
        if (!latest.current.handoff) fly(latest.current.selected, FLY_MS * 0.4)
      }, 120)
    }
    mapCommands.addEventListener('command', on)
    mapCommands.addEventListener('zoomTo', onZoomTo)
    mapCommands.addEventListener('layers', onLayers)
    mapCommands.addEventListener('frame', onFrame)
    return () => {
      clearTimeout(refit)
      mapCommands.removeEventListener('command', on)
      mapCommands.removeEventListener('zoomTo', onZoomTo)
      mapCommands.removeEventListener('layers', onLayers)
      mapCommands.removeEventListener('frame', onFrame)
    }
  }, [])

  // The year's satellite image and class colours.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const entry = city.years.find((y) => y.year === year) ?? city.years[city.years.length - 1]
    const coordinates = imageCorners(city)
    const rgb = map.getSource('study-rgb') as ImageSource
    // the source starts on the latest year: asking again would cancel that download and restart it
    if (rgb.url !== entry.rgb_url) rgb.updateImage({ url: entry.rgb_url, coordinates })
    let url: string | null = null
    let live = true
    colourClassMap(entry.class_url)
      .then((u) => {
        url = u
        if (live) (map.getSource('study-class') as ImageSource | undefined)?.updateImage({ url: u, coordinates })
      })
      .catch((e) => console.warn('Class map not shown:', e))
    return () => {
      live = false
      if (url) setTimeout(() => URL.revokeObjectURL(url!), 2000) // after the next image has replaced it
    }
  }, [ready, year])

  // Lakes: outlines, hover and selection, picking.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    ;(map.getSource('lakes') as GeoJSONSource).setData(lakesGeoJSON(lakes))
  }, [ready, lakes])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !selected) return
    map.setFeatureState({ source: 'lakes', id: selected }, { selected: true })
    const lake = lakes.find((lk) => lk.lake_id === selected)
    const marker = lake && new Marker({ element: label(lake.name, true), anchor: 'bottom' })
      .setLngLat([lake.centroid_lon, lake.centroid_lat])
      .addTo(map)
    return () => {
      if (map.getSource('lakes')) map.setFeatureState({ source: 'lakes', id: selected }, { selected: false })
      marker?.remove()
    }
  }, [ready, selected, lakes])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    let hovered: string | null = null
    let marker: Marker | null = null
    const setHover = (id: string | null) => {
      if (id === hovered) return
      if (hovered) map.setFeatureState({ source: 'lakes', id: hovered }, { hover: false })
      marker?.remove()
      marker = null
      hovered = id
      map.getCanvas().style.cursor = id ? 'pointer' : ''
      if (!id) return
      map.setFeatureState({ source: 'lakes', id }, { hover: true })
      const lake = latest.current.lakes.find((lk) => lk.lake_id === id)
      if (lake && id !== latest.current.selected)
        marker = new Marker({ element: label(lake.name, false), anchor: 'bottom' })
          .setLngLat([lake.centroid_lon, lake.centroid_lat])
          .addTo(map)
    }
    const onMove = (e: { features?: { id?: string | number }[] }) => setHover(String(e.features?.[0]?.id ?? '') || null)
    const onLeave = () => setHover(null)
    const onClick = (e: { features?: { id?: string | number }[] }) => {
      const id = e.features?.[0]?.id
      if (id !== undefined && !latest.current.handoff) latest.current.onPickLake(String(id))
    }
    map.on('mousemove', 'lake-fill', onMove)
    map.on('mouseleave', 'lake-fill', onLeave)
    map.on('click', 'lake-fill', onClick)
    return () => {
      map.off('mousemove', 'lake-fill', onMove)
      map.off('mouseleave', 'lake-fill', onLeave)
      map.off('click', 'lake-fill', onClick)
      setHover(null)
    }
  }, [ready])

  // Cyclones near India (GDACS), from the saved list.
  const storms = useCyclones()?.saved?.storms
  useEffect(() => {
    stormsRef.current = storms ?? [] // read by the "Show cyclones" command
    const map = mapRef.current
    if (!ready || !map) return
    ;(map.getSource('cyclones') as GeoJSONSource).setData(stormsGeoJSON(storms ?? []))
  }, [ready, storms])

  // Live rain radar and cloud pictures, only while switched on in the panel; drawn under the lakes.
  const live = useLiveLayers()
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    for (const kind of ['clouds', 'radar'] as LiveKind[]) {
      const id = `live-${kind}`
      const layer = live[kind].status === 'ready' ? live[kind].layer : undefined
      const shown = map.getSource(id) as { tiles?: string[] } | undefined
      if (shown && shown.tiles?.[0] === layer?.tiles[0]) continue
      if (map.getLayer(id)) map.removeLayer(id)
      if (shown) map.removeSource(id)
      if (!layer) continue
      map.addSource(id, { type: 'raster', tiles: layer.tiles, tileSize: 256, maxzoom: layer.maxzoom })
      map.addLayer({ id, type: 'raster', source: id,
        paint: { 'raster-opacity': LIVE_OPACITY[kind], 'raster-fade-duration': reducedMotion ? 0 : 300 } }, 'lake-fill')
    }
  }, [ready, live, reducedMotion])

  // People's uploaded outlines: dashed and light grey, so they never pass for verified lakes.
  const uploads = useUploads().data
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    ;(map.getSource('uploads') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: (uploads ?? []).map((u) => ({
        type: 'Feature',
        properties: { name: u.name },
        geometry: { type: 'MultiLineString', coordinates: u.rings_utm.map((ring) => ring.map(([x, y]) => utmToLonLat(x, y))) },
      })),
    })
  }, [ready, uploads])

  // The map is hidden from assistive tech: its content is in the panels. Its credit line is in the legend.
  return (
    <>
      <div
        ref={box}
        className={`geomap ${ready && !handoff ? 'is-shown' : ''} ${handoff ? 'is-following' : ''}`}
        aria-hidden="true"
        data-testid="street-map"
      />
      {/* Pointer crosshair over the map only (under the panels); frames a lake's name label when pointed at. */}
      {ready && !handoff && (
        <Crosshair
          containerRef={box}
          className="crosshair-layer"
          color="#43d3e6"
          opacity={0.55}
          showCoordinates={false}
          targetSelector=".maplabel"
          smoothing={reducedMotion ? 0 : 0.25}
          clickPulse={!reducedMotion}
          style={{ zIndex: 1 }}
        />
      )}
    </>
  )
}

const LIVE_OPACITY: Record<LiveKind, number> = { clouds: 0.55, radar: 0.8 }

function addOverlays(map: MapLibre, props: Props) {
  const { city } = props
  const coordinates = imageCorners(city)
  const latest = city.years[city.years.length - 1]
  // the year's image and class colours, under the labels
  map.addSource('study-rgb', { type: 'image', url: latest.rgb_url, coordinates })
  map.addLayer({ id: 'study-rgb', type: 'raster', source: 'study-rgb', paint: { 'raster-fade-duration': 0 } }, UNDER_LABELS)
  // transparent until the class colours are ready (1 x 1 transparent PNG)
  const blank = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
  map.addSource('study-class', { type: 'image', url: blank, coordinates })
  map.addLayer(
    { id: 'study-class', type: 'raster', source: 'study-class', paint: { 'raster-opacity': 0.55, 'raster-fade-duration': 0 } },
    UNDER_LABELS,
  )

  // buildings in 3D at street zoom, from OpenStreetMap heights
  map.addLayer(
    {
      id: 'buildings-3d',
      type: 'fill-extrusion',
      source: BASEMAP,
      'source-layer': 'buildings',
      minzoom: 14,
      paint: {
        'fill-extrusion-color': '#2a3547',
        'fill-extrusion-height': ['coalesce', ['get', 'height'], 6],
        'fill-extrusion-base': ['coalesce', ['get', 'min_height'], 0],
        'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 0.75],
      },
    },
    UNDER_LABELS,
  )

  // India's official boundaries (Natural Earth, India point of view), as in the opening flight
  map.addSource('india', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  fetch('/map/boundaries.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((d: { india: Ring[]; states: { rings: Ring[] }[]; bengaluru: Ring[] }) => {
      const lines = (kind: string, rings: Ring[]): Feature => ({
        type: 'Feature',
        properties: { kind },
        geometry: { type: 'MultiLineString', coordinates: rings },
      })
      ;(map.getSource('india') as GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: [lines('state', d.states.flatMap((s) => s.rings)), lines('india', d.india), lines('city', d.bengaluru)],
      })
    })
    .catch((e) => console.warn('Boundaries not loaded:', e))
  const kind = (k: string) => ['==', ['get', 'kind'], k] as ['==', ['get', string], string]
  map.addLayer({ id: 'states', type: 'line', source: 'india', filter: kind('state'),
    paint: { 'line-color': '#d6e6ff', 'line-opacity': 0.45, 'line-width': 1 } }, UNDER_LABELS)
  map.addLayer({ id: 'india', type: 'line', source: 'india', filter: kind('india'),
    paint: { 'line-color': '#ffffff', 'line-opacity': 0.85, 'line-width': 1.6 } }, UNDER_LABELS)
  map.addLayer({ id: 'city-boundary', type: 'line', source: 'india', filter: kind('city'),
    paint: { 'line-color': '#ffffff', 'line-opacity': 0.7, 'line-width': 1.4, 'line-dasharray': [3, 2] } }, UNDER_LABELS)

  // the 16 lakes: a near-invisible fill makes the whole water area clickable, the outline shows state
  map.addSource('lakes', { type: 'geojson', data: lakesGeoJSON(props.lakes), promoteId: 'lake_id' })
  const state = (k: string) => ['boolean', ['feature-state', k], false] as ['boolean', ['feature-state', string], boolean]
  map.addLayer({ id: 'lake-fill', type: 'fill', source: 'lakes',
    paint: { 'fill-color': '#43d3e6', 'fill-opacity': ['case', state('selected'), 0.14, state('hover'), 0.1, 0.01] } })
  // a soft cyan glow under each outline; brightest on the selected lake
  map.addLayer({ id: 'lake-glow', type: 'line', source: 'lakes', paint: {
    'line-color': '#22e3f2',
    'line-width': ['case', state('selected'), 10, 6],
    'line-blur': 6,
    'line-opacity': ['case', state('selected'), 0.55, state('hover'), 0.4, 0.22],
  } })
  map.addLayer({ id: 'lake-line', type: 'line', source: 'lakes', paint: {
    'line-color': ['case', state('selected'), '#9ff7ff', state('hover'), '#e6f7fb', '#22e3f2'],
    'line-width': ['case', state('selected'), 3, state('hover'), 2.4, 1.6],
  } })
  const level = ['match', ['get', 'level'], 'Red', '#ff6b6b', 'Orange', '#f4b740', '#8fd694'] as unknown as string
  map.addSource('cyclones', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  map.addLayer({ id: 'cyclone-track', type: 'line', source: 'cyclones', filter: ['==', ['geometry-type'], 'LineString'],
    paint: { 'line-color': level, 'line-width': ['case', ['get', 'active'], 3, 2], 'line-opacity': ['case', ['get', 'active'], 0.95, 0.6],
      'line-dasharray': [2, 1.5] } })
  map.addLayer({ id: 'cyclone-point', type: 'circle', source: 'cyclones', filter: ['==', ['geometry-type'], 'Point'],
    paint: { 'circle-color': level, 'circle-radius': ['case', ['get', 'active'], 7, 5], 'circle-stroke-color': '#0b1220',
      'circle-stroke-width': 1.5, 'circle-opacity': ['case', ['get', 'active'], 1, 0.7] } })
  map.addSource('uploads', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  map.addLayer({ id: 'uploads', type: 'line', source: 'uploads',
    paint: { 'line-color': '#c9d6e3', 'line-width': 1.8, 'line-dasharray': [2, 1.5] } })
}
