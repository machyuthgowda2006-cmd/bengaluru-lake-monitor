import assert from 'node:assert/strict'
import { test } from 'node:test'
import { liveState } from '../src/lib/liveState.ts'

test('LIVE only for weather fetched within 15 minutes while online', () => {
  assert.equal(liveState(3, true, true).live, true)
  assert.equal(liveState(15, true, true).label, 'LIVE MONITOR')
  // stale, missing, failed or offline: never live
  assert.deepEqual(liveState(16, true, true), { live: false, label: 'OFFLINE', reason: 'Last weather fetch 16 min ago; live means within 15 minutes.' })
  assert.equal(liveState(180, true, true).reason, 'Last weather fetch 3 h ago; live means within 15 minutes.')
  assert.equal(liveState(null, false, true).reason, 'No weather has been fetched yet.')
  assert.equal(liveState(2, true, false).reason, 'This computer is offline.')
  assert.equal(liveState(2, true, true, true).live, false)
})
