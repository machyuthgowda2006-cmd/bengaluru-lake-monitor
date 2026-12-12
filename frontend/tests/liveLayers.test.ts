import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  LiveLayerError, cloudDomainsUrl, liveLabel, loadClouds, loadRadar, newestListedTime, radarFromIndex,
} from '../src/lib/liveLayers.ts'

// Shapes copied from real replies (RainViewer weather-maps.json, GIBS describeDomains), Dec 2026.
const INDEX = {
  version: '2.0', generated: 1797047128, host: 'https://tilecache.rainviewer.com',
  radar: { past: [{ time: 1797046200, path: '/v2/radar/006006ab202a' }, { time: 1797046800, path: '/v2/radar/3d93b29dc4a1' }], nowcast: [] },
  satellite: { infrared: [] },
}
const DOMAINS = "<Domains><DimensionDomain><ows:Identifier>time</ows:Identifier><Domain>2026-12-12/2026-12-12T02:30:00Z/PT10M,2026-12-12T02:50:00Z/2026-12-12T03:30:00Z/PT10M</Domain><Size>2</Size></DimensionDomain></Domains>"

const reply = (ok: boolean, body: unknown = {}) => ({
  ok, status: ok ? 200 : 404, json: async () => body, text: async () => String(body),
})

test('radar uses the newest past frame, capped at zoom 7, with its time and credit', () => {
  const l = radarFromIndex(INDEX)
  assert.equal(l.time, new Date(1797046800 * 1000).toISOString())
  assert.deepEqual(l.tiles, ['https://tilecache.rainviewer.com/v2/radar/3d93b29dc4a1/256/{z}/{x}/{y}/2/1_0.png'])
  assert.equal(l.maxzoom, 7)
  assert.match(l.credit.text, /RainViewer/)
})

test('a radar reply in another shape is refused, not guessed at', () => {
  for (const bad of [null, {}, { host: 'https://x', radar: { past: [] } }, { host: 'http://x', radar: { past: INDEX.radar.past } },
    { host: 'https://x', radar: { past: [{ time: '1', path: '/a' }] } }])
    assert.throws(() => radarFromIndex(bad), LiveLayerError)
})

test('newest cloud time is the end of the last listed range', () => {
  assert.equal(newestListedTime(DOMAINS).toISOString(), '2026-12-12T03:30:00.000Z')
  assert.throws(() => newestListedTime('<Domains></Domains>'), LiveLayerError)
})

test('cloud time steps back until a tile is really there', async () => {
  const asked: string[] = []
  const get = async (url: string) => {
    asked.push(url)
    if (url.endsWith('.xml')) return reply(true, DOMAINS)
    // 03:30: nothing yet. 03:20: the India tile is there but one city tile is not (seen live). 03:10: all there.
    if (url.includes('2026-12-12T03:20:00Z')) return reply(!url.endsWith('/6/29/46.png'))
    return reply(url.includes('2026-12-12T03:10:00Z'))
  }
  const l = await loadClouds(get, new Date('2026-12-12T03:52:00Z'))
  assert.equal(l.time, '2026-12-12T03:10:00.000Z')
  assert.equal(l.maxzoom, 6)
  assert.equal(asked.filter((u) => u.endsWith('.png')).length, 15) // 5 tiles at each of 03:30, 03:20, 03:10
  assert.ok(l.tiles[0].includes('/2026-12-12T03:10:00Z/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png'))
})

test('no ready cloud picture, or a failed service, is an error', async () => {
  await assert.rejects(loadClouds(async (u) => reply(u.endsWith('.xml'), DOMAINS), new Date()), LiveLayerError)
  await assert.rejects(loadClouds(async () => reply(false), new Date()), /answered 404/)
  await assert.rejects(loadRadar(async () => reply(false)), /answered 404/)
})

test('the cloud time list covers the last 24 hours', () => {
  assert.ok(cloudDomainsUrl(new Date('2026-12-12T03:52:10.500Z')).endsWith('/all/2026-12-11T03:52:10Z--2026-12-12T03:52:10Z.xml'))
})

test('labels give the picture time in IST and its age; old pictures say so', () => {
  const l = radarFromIndex(INDEX) // 1797046800 = 2026-12-12 03:40 UTC = 9:10 am IST
  assert.equal(liveLabel(l, new Date((1797046800 + 12 * 60) * 1000)), 'Rain radar at 9:10 am IST, 12 min ago')
  assert.equal(liveLabel(l, new Date((1797046800 + 125 * 60) * 1000)), 'Rain radar at 9:10 am IST, 2 h 5 min ago (old)')
})
