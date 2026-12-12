// The street map's camera, matched to the 3D flight. MapLibre places its camera 0.5 * height / tan(fov / 2)
// pixels from the centre point; at zoom z one pixel there covers cos(lat) * 2πR / (512 * 2^z) metres.
// Solving for z gives the zoom at which the map shows exactly what the 3D camera sees from `altKm`.
import type { Pose } from '../three/cameraPath.ts'

export const MAP_FOV = 40 // the 3D scene's vertical field of view, used by the map too
const EARTH_CIRCUMFERENCE_M = 2 * Math.PI * 6378137
const rad = (d: number) => (d * Math.PI) / 180

export interface MapView {
  center: [number, number]
  zoom: number
  pitch: number
  bearing: number
}

/** Map view for a flight pose: same ground point, distance and tilt; looking north, as the flight does. */
export function poseToMapView(p: Pose, heightPx: number): MapView {
  const cameraPx = (0.5 * heightPx) / Math.tan(rad(MAP_FOV / 2))
  const zoom = Math.log2((EARTH_CIRCUMFERENCE_M * Math.cos(rad(p.lat)) * cameraPx) / (512 * p.altKm * 1000))
  return { center: [p.lon, p.lat], zoom, pitch: p.tilt, bearing: 0 }
}

/** Metres per screen pixel at the map's centre (used by the test, and handy for checks). */
export function metresPerPixel(view: MapView) {
  return (EARTH_CIRCUMFERENCE_M * Math.cos(rad(view.center[1]))) / (512 * 2 ** view.zoom)
}

export interface Padding { top: number; bottom: number; left: number; right: number }
type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>

/**
 * Map padding that keeps a framed lake inside the visible map frame (the dashboard shows the map in a
 * frame, not full screen) and clear of the page panel over it. Wide screens: the panel sits on the
 * frame's right. Phones: the strip between the panel above and the legend below. Without a frame, the
 * whole screen counts as the frame.
 */
export function framePadding(viewport: { w: number; h: number }, frame?: Box, panel?: Box, legend?: Box): Padding {
  const f = frame ?? { left: 0, top: 0, right: viewport.w, bottom: viewport.h }
  const m = frame ? 16 : 24
  const pad: Padding = { top: f.top + m, left: f.left + m, right: viewport.w - f.right + m, bottom: viewport.h - f.bottom + m }
  if (viewport.w > 760) {
    if (panel && panel.left > f.left && panel.left < f.right && panel.left - f.left > 240) pad.right = viewport.w - panel.left + m
  } else {
    if (panel && panel.bottom > f.top && f.bottom - panel.bottom > 120) pad.top = panel.bottom + m
    if (legend && legend.top < f.bottom && legend.top - (pad.top - m) > 120) pad.bottom = viewport.h - legend.top + m
  }
  return pad
}

const NICE_METRES = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000]

/** The longest round distance that fits in `maxPx` at this ground scale, for the map's scale bar. */
export function scaleBar(metresPerPx: number, maxPx: number): { px: number; label: string; halfLabel: string } | null {
  if (!(metresPerPx > 0) || !(maxPx > 0)) return null
  const fit = NICE_METRES.filter((m) => m / metresPerPx <= maxPx)
  if (!fit.length) return null
  const m = fit[fit.length - 1]
  if (m / metresPerPx < 24) return null // too short to read: no bar rather than a misleading speck
  const km = m >= 1000 // both marks in the same unit: "0.5 km" and "1 km"
  const words = (v: number) => (km ? `${v / 1000} km` : `${v} m`)
  return { px: Math.round(m / metresPerPx), label: words(m), halfLabel: words(m / 2) }
}
