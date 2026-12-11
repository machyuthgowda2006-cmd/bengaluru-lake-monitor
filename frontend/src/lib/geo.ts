// Geometry helpers shared by the 3D scenes. Earth is a unit sphere (radius 1 = 6371 km).
import * as THREE from 'three'

export const EARTH_RADIUS_KM = 6371
export const BENGALURU = { lat: 12.97, lon: 77.62 }

/** Unit-sphere position for a latitude/longitude, matching three.js SphereGeometry UVs. */
export function latLonToVec3(lat: number, lon: number, r = 1): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - lat)
  const theta = THREE.MathUtils.degToRad(lon + 180)
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta))
}

/**
 * Local east-north-up frame at a point on the globe. The city map is laid in this frame, so
 * the flight from orbit ends on a map that sits exactly where Bengaluru is on the Earth.
 */
export function enuFrame(lat: number, lon: number) {
  const up = latLonToVec3(lat, lon).normalize()
  const north = new THREE.Vector3(0, 1, 0).sub(up.clone().multiplyScalar(up.y)).normalize()
  const east = new THREE.Vector3().crossVectors(north, up).normalize()
  const basis = new THREE.Matrix4().makeBasis(east, up, north.clone().negate())
  return { up, north, east, quaternion: new THREE.Quaternion().setFromRotationMatrix(basis) }
}

/** Kilometres to scene units. */
export const km = (v: number) => v / EARTH_RADIUS_KM
