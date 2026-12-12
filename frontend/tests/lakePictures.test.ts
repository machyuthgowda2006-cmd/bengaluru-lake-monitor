import { test } from 'node:test'
import assert from 'node:assert/strict'
import { latestPicture } from '../src/lib/lakePictures.ts'
import type { SceneImage } from '../src/lib/api.ts'

const img = (date: string, over: Partial<SceneImage> = {}): SceneImage => ({
  date, year: Number(date.slice(0, 4)), method: 'unet_v2', scene_id: `s-${date}`, cloud_pct: 0, skipped: false,
  rgb_url: `/media/lakes/x/${date}_rgb.jpg`, class_url: null, ...over,
})

test('picks the newest scene that has a colour picture', () => {
  assert.deepEqual(latestPicture([img('2019-01-02'), img('2025-02-16'), img('2021-03-04')]), {
    date: '2025-02-16', url: '/media/lakes/x/2025-02-16_rgb.jpg',
  })
})

test('skips skipped scenes and scenes without an exported picture', () => {
  const pick = latestPicture([img('2020-01-01'), img('2025-01-01', { skipped: true }), img('2024-01-01', { rgb_url: null })])
  assert.equal(pick?.date, '2020-01-01')
})

test('returns null when no scene has a usable picture', () => {
  assert.equal(latestPicture([]), null)
  assert.equal(latestPicture([img('2025-01-01', { skipped: true })]), null)
})
