// The opening flight as a few poses; the camera interpolates between them.
// Altitude is interpolated in log space so the zoom from orbit to street level feels even.
import * as THREE from 'three'
import { enuFrame, km, latLonToVec3 } from '../lib/geo'

export const CITY_TILT = 42

export interface Pose {
  lat: number
  lon: number
  altKm: number // camera distance from the target point
  tilt: number // degrees from straight down (0 = looking straight down)
}

/** Camera position and orientation for a pose: look at the ground point, tilted towards north. */
export function poseToCamera(p: Pose) {
  const { up, north } = enuFrame(p.lat, p.lon)
  const target = latLonToVec3(p.lat, p.lon)
  const t = THREE.MathUtils.degToRad(p.tilt)
  const d = km(p.altKm)
  const position = target
    .clone()
    .add(up.clone().multiplyScalar(d * Math.cos(t)))
    .add(north.clone().multiplyScalar(-d * Math.sin(t)))
  return { position, target, up: t < 0.05 ? north : up }
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const e = t * t * (3 - 2 * t)
  return {
    lat: a.lat + (b.lat - a.lat) * e,
    lon: a.lon + (b.lon - a.lon) * e,
    altKm: Math.exp(Math.log(a.altKm) + (Math.log(b.altKm) - Math.log(a.altKm)) * e),
    tilt: a.tilt + (b.tilt - a.tilt) * e,
  }
}

/** Piecewise path through poses for t in 0..1 (equal time per segment). */
export function samplePath(poses: Pose[], t: number): Pose {
  const n = poses.length - 1
  const x = Math.min(Math.max(t, 0), 1) * n
  const i = Math.min(Math.floor(x), n - 1)
  return lerpPose(poses[i], poses[i + 1], x - i)
}

export function introPoses(city: { lat: number; lon: number }, finalAltKm = 34): Pose[] {
  return [
    { lat: 5, lon: 40, altKm: 26000, tilt: 0 }, // Earth from deep space, Africa/Indian Ocean in view
    { lat: 21, lon: 79, altKm: 6500, tilt: 0 }, // India: the states appear
    { lat: 15.2, lon: 76.4, altKm: 1500, tilt: 12 }, // Karnataka, highlighted
    { lat: city.lat - 0.05, lon: city.lon, altKm: 160, tilt: 30 }, // Bengaluru: the city boundary
    { lat: city.lat, lon: city.lon, altKm: finalAltKm, tilt: CITY_TILT }, // the study area fills the view
  ]
}

/**
 * Camera distance (km) at which a w x h km area, seen at `tiltDeg`, fits the screen with some room
 * for the panels. Narrow portrait screens are limited by width, so they sit further back.
 */
export function fitDistanceKm(wKm: number, hKm: number, aspect: number, fovDeg: number, tiltDeg: number, margin = 1.35) {
  const t = Math.tan(THREE.MathUtils.degToRad(fovDeg / 2))
  const byWidth = wKm / 2 / (t * aspect)
  const byHeight = (hKm / 2) * Math.cos(THREE.MathUtils.degToRad(tiltDeg)) / t
  return margin * Math.max(byWidth, byHeight)
}
