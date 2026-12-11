import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BANDS, bandOpacity } from '../src/three/altitudeFade.ts'

test('a layer is hidden far away, visible in its band, hidden again close up', () => {
  const b = BANDS.karnataka
  assert.equal(bandOpacity(20000, b), 0)
  assert.equal(bandOpacity(1000, b), 1)
  assert.equal(bandOpacity(30, b), 0)
  const mid = bandOpacity(3200, b)
  assert.ok(mid > 0 && mid < 1)
})

test('storyboard order: India first, then Karnataka, then Bengaluru', () => {
  const first = (band: keyof typeof BANDS) => [...Array(200)].map((_, i) => 26000 * 0.95 ** i).find((a) => bandOpacity(a, BANDS[band]) > 0.5)!
  assert.ok(first('states') > first('karnataka'))
  assert.ok(first('karnataka') > first('bengaluru'))
  // at the city view (~34 km) only the Bengaluru boundary remains
  assert.equal(bandOpacity(34, BANDS.states), 0)
  assert.ok(bandOpacity(34, BANDS.bengaluru) > 0.9)
})
