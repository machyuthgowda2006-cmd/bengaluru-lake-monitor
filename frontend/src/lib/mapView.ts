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

/**
 * Screen area left free by the rail and the page panel, as map padding, so a framed lake is never under a
 * panel. Desktop: between the rail and the panel. Phones: the strip between the panel and the legend.
 */
export function freePadding(viewport: { w: number; h: number }, rail?: DOMRect, panel?: DOMRect, legend?: DOMRect): Padding {
  const pad: Padding = { top: 24, bottom: 24, left: 24, right: 24 }
  if (viewport.w > 760) {
    const left = rail ? rail.right : 0
    const right = panel ? panel.left : viewport.w
    if (right - left > 240) Object.assign(pad, { left: left + 24, right: viewport.w - right + 24 })
  } else {
    const top = panel ? panel.bottom : 0
    const bottom = legend ? legend.top : viewport.h
    if (bottom - top > 120) Object.assign(pad, { top: top + 16, bottom: viewport.h - bottom + 16 })
  }
  return pad
}
