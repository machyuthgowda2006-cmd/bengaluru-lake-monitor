import assert from 'node:assert/strict'
import { test } from 'node:test'
import { utmToLonLat } from '../src/lib/utm.ts'

// expected values from pyproj 3.8 (EPSG:32643 -> EPSG:4326), the library the backend uses
const CASES = [
  [775430, 1425220, 77.5379305, 12.879947], // the study area's four corners
  [803900, 1425220, 77.8000551, 12.8772749],
  [803900, 1447670, 77.8023272, 13.0800402],
  [775430, 1447670, 77.5399904, 13.0827558],
  [500000, 0, 75, 0],
  [300000, 2000000, 73.1101893, 18.0794547],
]

test('UTM 43N converts to longitude/latitude as pyproj does (within 1 cm)', () => {
  for (const [x, y, lon, lat] of CASES) {
    const [gotLon, gotLat] = utmToLonLat(x, y)
    assert.ok(Math.abs(gotLon - lon) < 1e-7 && Math.abs(gotLat - lat) < 1e-7, `${x},${y} -> ${gotLon},${gotLat}`)
  }
})
