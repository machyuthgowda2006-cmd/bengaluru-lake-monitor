import { test } from 'node:test'
import assert from 'node:assert/strict'
import { forecastStatus, formatAge, formatDay, mm, type WeatherView } from '../src/lib/rain.ts'

const base: WeatherView = {
  forecast: null, age_minutes: null, is_current: false, current_for_hours: 3, advisories: [],
  imd_bands: [], imd_reference: '', official_sources: [],
}
const forecast = { fetched_at: '2026-12-11T06:00:00+00:00', source: 's', source_url: 'u', licence: 'l', timezone: 'Asia/Kolkata', lakes: [] }

test('ages read naturally', () => {
  assert.equal(formatAge(0), 'just now')
  assert.equal(formatAge(42), '42 min ago')
  assert.equal(formatAge(185), '3 h 5 min ago')
  assert.equal(formatAge(60 * 72), '3 days ago')
})

test('no forecast is never shown as one', () => {
  assert.equal(forecastStatus(base).tone, 'none')
})

test('only the API decides a forecast is current', () => {
  const now = forecastStatus({ ...base, forecast, age_minutes: 30, is_current: true })
  assert.equal(now.tone, 'current')
  assert.match(now.detail, /^Last updated 11 Dec 2026, 11:30 (am|AM) IST \(30 min ago\)$/)
  const old = forecastStatus({ ...base, forecast, age_minutes: 30, is_current: false })
  assert.equal(old.tone, 'saved')
  assert.equal(old.title, 'Saved forecast, not current')
  assert.match(old.detail, /Older than 3 hours/)
})

test('days and amounts', () => {
  assert.equal(formatDay('2026-12-12'), 'Sat, 12 Dec')
  assert.equal(mm(64.5), '64.5 mm')
  assert.equal(mm(null), '—')
})
