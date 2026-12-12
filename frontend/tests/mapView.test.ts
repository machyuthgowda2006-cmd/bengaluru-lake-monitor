import assert from 'node:assert/strict'
import { test } from 'node:test'
import { framePadding, MAP_FOV, metresPerPixel, poseToMapView, scaleBar } from '../src/lib/mapView.ts'

test('the street map shows the same ground scale as the 3D camera at hand-off', () => {
  for (const [lat, altKm, h] of [[12.97, 34, 900], [12.93, 160, 1043], [0, 5, 600]]) {
    const view = poseToMapView({ lat, lon: 77.6, altKm, tilt: 42 }, h)
    // 3D camera: the screen's height spans 2 * d * tan(fov / 2) at distance d, over h pixels
    const seen = (2 * altKm * 1000 * Math.tan((MAP_FOV / 2) * (Math.PI / 180))) / h
    assert.ok(Math.abs(metresPerPixel(view) / seen - 1) < 1e-9, `${lat}, ${altKm} km`)
    assert.deepEqual([view.pitch, view.bearing, view.center], [42, 0, [77.6, lat]])
  }
})

test('padding keeps a framed lake inside the map frame and clear of the panel', () => {
  const r = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom })
  // desktop: the frame right of the sidebar and below the header; a page panel on the frame's right
  assert.deepEqual(framePadding({ w: 1600, h: 900 }, r(260, 140, 1580, 880), r(1100, 160, 1560, 860)),
    { top: 156, bottom: 36, left: 276, right: 516 })
  // the Home page: cards sit outside the frame, so only the frame counts
  assert.deepEqual(framePadding({ w: 1600, h: 900 }, r(260, 140, 1260, 640)), { top: 156, bottom: 276, left: 276, right: 356 })
  // a phone: the strip between the panel and the legend inside the frame
  assert.deepEqual(framePadding({ w: 390, h: 844 }, r(0, 120, 390, 844), r(0, 130, 390, 400), r(0, 780, 390, 844)),
    { top: 416, bottom: 80, left: 16, right: 16 })
  // no frame: the whole screen, with the old 24 px margins
  assert.deepEqual(framePadding({ w: 1000, h: 900 }), { top: 24, bottom: 24, left: 24, right: 24 })
  // a panel too wide to leave room is ignored rather than squeezing the lake to nothing
  assert.deepEqual(framePadding({ w: 1000, h: 900 }, r(300, 0, 1000, 900), r(500, 0, 1000, 900)),
    { top: 16, bottom: 16, left: 316, right: 16 })
})

test('the scale bar picks the longest round distance that fits', () => {
  assert.deepEqual(scaleBar(5, 160), { px: 100, label: '500 m', halfLabel: '250 m' })
  assert.deepEqual(scaleBar(6, 180), { px: 167, label: '1 km', halfLabel: '0.5 km' })
  assert.deepEqual(scaleBar(400, 180), { px: 125, label: '50 km', halfLabel: '25 km' })
  assert.equal(scaleBar(0, 180), null)
  assert.equal(scaleBar(1e6, 180), null)
})
