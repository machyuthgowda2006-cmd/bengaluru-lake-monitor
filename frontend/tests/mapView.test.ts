import assert from 'node:assert/strict'
import { test } from 'node:test'
import { freePadding, MAP_FOV, metresPerPixel, poseToMapView } from '../src/lib/mapView.ts'

test('the street map shows the same ground scale as the 3D camera at hand-off', () => {
  for (const [lat, altKm, h] of [[12.97, 34, 900], [12.93, 160, 1043], [0, 5, 600]]) {
    const view = poseToMapView({ lat, lon: 77.6, altKm, tilt: 42 }, h)
    // 3D camera: the screen's height spans 2 * d * tan(fov / 2) at distance d, over h pixels
    const seen = (2 * altKm * 1000 * Math.tan((MAP_FOV / 2) * (Math.PI / 180))) / h
    assert.ok(Math.abs(metresPerPixel(view) / seen - 1) < 1e-9, `${lat}, ${altKm} km`)
    assert.deepEqual([view.pitch, view.bearing, view.center], [42, 0, [77.6, lat]])
  }
})

test('padding keeps the framed area clear of the rail and the panel', () => {
  const r = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom }) as DOMRect
  assert.deepEqual(freePadding({ w: 1600, h: 900 }, r(0, 0, 260, 900), r(1100, 0, 1600, 900)),
    { top: 24, bottom: 24, left: 284, right: 524 })
  // a phone: the strip between the panel and the legend
  assert.deepEqual(freePadding({ w: 390, h: 844 }, undefined, r(0, 0, 390, 400), r(0, 780, 390, 844)),
    { top: 416, bottom: 80, left: 24, right: 24 })
  // no room left: fall back to small margins
  assert.deepEqual(freePadding({ w: 1000, h: 900 }, r(0, 0, 400, 900), r(500, 0, 1000, 900)),
    { top: 24, bottom: 24, left: 24, right: 24 })
})
