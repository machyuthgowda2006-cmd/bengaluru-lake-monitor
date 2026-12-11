// Run with: npm test (Node's built-in runner; Node 24 strips the TypeScript types itself).
// Synthetic geometry only: a 1 km test city and one square test lake with a hole.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lakeAtUv, utmToLocal } from '../src/three/lakeGeometry.ts'

const city = { utm_bounds: [0, 0, 1000, 1000] } as never
const lake = {
  lake_id: 'testlake',
  window: { utm_bounds: [100, 100, 300, 300] },
  outline_norm: [
    [[0.25, 0.25], [0.75, 0.25], [0.75, 0.75], [0.25, 0.75]],
    [[0.45, 0.45], [0.55, 0.45], [0.55, 0.55], [0.45, 0.55]], // island (hole)
  ],
} as never
const uv = (x: number, y: number) => ({ x: x / 1000, y: y / 1000 })

test('a click on the water picks the lake', () => {
  assert.equal(lakeAtUv(uv(160, 240), city, [lake])?.lake_id, 'testlake')
})

test('a click on an island inside the outline picks nothing', () => {
  assert.equal(lakeAtUv(uv(200, 200), city, [lake]), null)
})

test('a click inside the image window but outside the outline picks nothing', () => {
  assert.equal(lakeAtUv(uv(110, 290), city, [lake]), null)
})

test('a click far from any lake picks nothing', () => {
  assert.equal(lakeAtUv(uv(900, 900), city, [lake]), null)
})

test('outline v runs from the window top (north) down', () => {
  // v = 0.3 sits 60 m below the window's north edge (y = 300): inside the ring
  assert.equal(lakeAtUv(uv(160, 300 - 0.3 * 200), city, [lake])?.lake_id, 'testlake')
  // the mirror point near the south edge (v = 0.9) is outside the ring
  assert.equal(lakeAtUv(uv(160, 300 - 0.9 * 200), city, [lake]), null)
})

test('UTM to plane: west edge is -x, north edge is -z', () => {
  const nw = utmToLocal(city, 0, 1000)
  const se = utmToLocal(city, 1000, 0)
  assert.ok(nw.x < 0 && nw.z < 0)
  assert.ok(se.x > 0 && se.z > 0)
  assert.ok(Math.abs(nw.x + se.x) < 1e-12 && Math.abs(nw.z + se.z) < 1e-12)
})
