// Mapping between the city map's UTM grid, its local 3D plane and the lake outlines.
// Local plane: x east, z south (grid north = -z), centred on the study area; units are scene units.
import * as THREE from 'three'
import type { CityMeta, LakeDetail } from '../lib/api'
import { km } from '../lib/geo.ts' // explicit .ts so Node's test runner can load this file

/** UTM metres -> local plane position (y = lift above the map). */
export function utmToLocal(city: CityMeta, x: number, y: number, lift = 0) {
  const [X0, Y0, X1, Y1] = city.utm_bounds
  const W = km((X1 - X0) / 1000)
  const H = km((Y1 - Y0) / 1000)
  return new THREE.Vector3(((x - X0) / (X1 - X0) - 0.5) * W, lift, ((Y1 - y) / (Y1 - Y0) - 0.5) * H)
}

/** Lake outline rings in the local plane, from the normalised outline over its image window. */
export function outlinePoints(lake: LakeDetail, city: CityMeta, lift: number): THREE.Vector3[][] {
  const [wx0, wy0, wx1, wy1] = lake.window.utm_bounds
  return lake.outline_norm.map((ring) =>
    ring.map(([u, v]) => utmToLocal(city, wx0 + u * (wx1 - wx0), wy1 - v * (wy1 - wy0), lift)),
  )
}

/** Centre of the lake's image window and its larger side in km (window includes a 300 m margin). */
export function lakeFocus(lake: LakeDetail, city: CityMeta) {
  const [wx0, wy0, wx1, wy1] = lake.window.utm_bounds
  return {
    local: utmToLocal(city, (wx0 + wx1) / 2, (wy0 + wy1) / 2),
    extentKm: Math.max(wx1 - wx0, wy1 - wy0) / 1000,
  }
}

/** Even-odd point-in-polygon over all rings (handles multipolygon parts and holes). */
function insideRings(u: number, v: number, rings: number[][][]) {
  let inside = false
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ui, vi] = ring[i]
      const [uj, vj] = ring[j]
      if (vi > v !== vj > v && u < ((uj - ui) * (v - vi)) / (vj - vi) + ui) inside = !inside
    }
  }
  return inside
}

/** Which lake (if any) lies under a point of the city map, given the plane's texture coordinates. */
export function lakeAtUv(uv: { x: number; y: number }, city: CityMeta, lakes: LakeDetail[]): LakeDetail | null {
  const [X0, Y0, X1, Y1] = city.utm_bounds
  const x = X0 + uv.x * (X1 - X0)
  const y = Y0 + uv.y * (Y1 - Y0)
  for (const lake of lakes) {
    const [wx0, wy0, wx1, wy1] = lake.window.utm_bounds
    if (x < wx0 || x > wx1 || y < wy0 || y > wy1) continue
    if (insideRings((x - wx0) / (wx1 - wx0), (wy1 - y) / (wy1 - wy0), lake.outline_norm)) return lake
  }
  return null
}
