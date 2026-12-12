// Weather now (Open-Meteo current conditions) and cyclones near India (GDACS). The API replies are replaced by
// test data, so nothing here goes online; every value below is a test value, not real weather or a real storm.
import { expect, test, type Page } from '@playwright/test'
import { E2E_ADMIN } from './accounts'
import { open } from './helpers'

const now = {
  time: '2026-12-11T11:15+05:30', condition: 'Slight rain', temp_c: 24.1, feels_c: 25.0, humidity_pct: 71,
  rain_mm: 0.4, cloud_pct: 90, wind_kmh: 12.3, wind_from_deg: 250, gust_kmh: 30.2,
}
const weather = (conditionsAreNow: boolean) => ({
  forecast: {
    fetched_at: '2026-12-11T05:50:00+00:00', source: 'test data', source_url: 'test', licence: 'test', timezone: 'Asia/Kolkata',
    lakes: [{ lake_id: 'bellandur', name: 'Bellandur', grid_lat: 12.9, grid_lon: 77.66, now,
      days: [{ date: '2026-12-11', rain_mm: 1, chance_pct: 10 }] }],
  },
  age_minutes: conditionsAreNow ? 10 : 150, is_current: true, current_for_hours: 3,
  conditions_are_now: conditionsAreNow, conditions_now_minutes: 60, advisories: [],
  imd_bands: [{ name: 'Heavy', from_mm: 64.5 }], imd_reference: 'test', official_sources: [],
})

const storm = (name: string, active: boolean, level: string) => ({
  event_id: name.length, episode_id: 1, name, alert_level: level, active, from: '2026-11-01T00:00:00',
  to: '2026-11-03T06:00:00', updated: null, countries: 'India', severity_text: 'Tropical Storm (test wind text)',
  point: [80.2, 15.8], track: [[[85, 14], [80, 13]]], track_source: 'test', closest_km: 384,
  report_url: 'https://www.gdacs.org/report.aspx?test',
})
const cyclones = (saved: boolean, ageMinutes = 5) => ({
  source: 'GDACS (test)', source_site: 'https://www.gdacs.org/',
  terms: 'GDACS cyclone alerts are produced automatically, without review by experts.',
  official_sources: [{ name: 'IMD Regional Specialised Meteorological Centre, New Delhi', url: 'https://rsmcnewdelhi.imd.gov.in/' }],
  current_for_hours: 3, region: {},
  saved: saved ? { fetched_at: '2026-12-11T06:00:00+00:00', listed_worldwide: 9,
    storms: [storm('TESTACTIVE-26', true, 'Red'), storm('TESTPAST-26', false, 'Orange')] } : null,
  age_minutes: saved ? ageMinutes : null, is_current: saved && ageMinutes <= 180,
})

async function serve(page: Page, w: object, c: object) {
  await page.route('**/api/weather', (r) => r.fulfill({ json: w }))
  await page.route('**/api/cyclones', (r) => r.fulfill({ json: c }))
}

test('weather now is called "now" only when recent, and says it is a model value', async ({ page }) => {
  await serve(page, weather(true), cyclones(false))
  await open(page, '/rain')
  await expect(page.getByText(/Now \(model value for 11:15 (am|AM) IST\)/)).toBeVisible()
  const table = page.getByRole('region', { name: 'Current weather table' })
  await expect(table).toContainText('Slight rain')
  await expect(table).toContainText('24.1 °C')
  await expect(table).toContainText('12 km/h W')
  await expect(page.getByText(/not a weather-station reading/)).toBeVisible()
})

test('older conditions are labelled saved, not current', async ({ page }) => {
  await serve(page, weather(false), cyclones(false))
  await open(page, '/rain')
  await expect(page.getByText(/At 11 Dec 2026, 11:15 (am|AM) IST, saved, not current/)).toBeVisible()
  await expect(page.getByText(/Now \(model value/)).toHaveCount(0)
})

test('the selected lake on the 3D map shows its weather', async ({ page }) => {
  await serve(page, weather(true), cyclones(false))
  await open(page, '/map') // the helper opens it with ?lake=bellandur
  await expect(page.getByLabel('Weather at this lake')).toContainText('24.1 °C')
})

test('cyclones: GDACS words shown as GDACS, active and past told apart, official link', async ({ page }) => {
  await serve(page, weather(true), cyclones(true))
  await open(page, '/rain')
  await expect(page.getByRole('status', { name: 'Cyclone list status' })).toContainText('Current cyclone list')
  const list = page.getByRole('list', { name: 'Cyclones near India' })
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list.getByRole('listitem').first()).toContainText('Active when checked')
  await expect(list.getByRole('listitem').first()).toContainText('GDACS Red alert')
  await expect(list.getByRole('listitem').nth(1)).toContainText('Not active')
  await expect(list).toContainText('GDACS: “Tropical Storm (test wind text)”')
  await expect(list).toContainText('within about 384 km of the study area')
  await expect(page.getByText(/without review by experts/)).toBeVisible()
  await expect(page.getByRole('link', { name: /Regional Specialised Meteorological Centre/ })).toHaveAttribute('href', 'https://rsmcnewdelhi.imd.gov.in/')
  await expect(page.getByRole('button', { name: 'Show cyclones on map' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Check for cyclones' })).toHaveCount(0) // visitors cannot fetch
})

test('an old cyclone list is a saved copy, and none saved says how to get one', async ({ page }) => {
  await serve(page, weather(true), cyclones(true, 5 * 60))
  await open(page, '/rain')
  await expect(page.getByRole('status', { name: 'Cyclone list status' })).toContainText('Saved cyclone list, not current')
  await page.unrouteAll()
  await serve(page, weather(true), cyclones(false))
  await open(page, '/rain')
  await expect(page.getByRole('status', { name: 'Cyclone list status' })).toContainText('No cyclone list saved yet')
})

test('a failed cyclone check is reported and the saved list stays', async ({ page }) => {
  const r = await page.request.post('/api/auth/login', { data: E2E_ADMIN, headers: { 'X-Requested-With': 'lakes-app' } })
  expect(r.ok()).toBe(true)
  await serve(page, weather(true), cyclones(true))
  await page.route('**/api/cyclones/refresh', (r) => r.fulfill({ status: 502, json: { detail: 'GDACS could not be reached (ConnectError). Is the laptop online?' } }))
  await open(page, '/rain')
  await page.getByRole('button', { name: 'Check for cyclones' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'No new cyclone list' })).toContainText('Is the laptop online?')
  await expect(page.getByRole('list', { name: 'Cyclones near India' }).getByRole('listitem')).toHaveCount(2)
})
