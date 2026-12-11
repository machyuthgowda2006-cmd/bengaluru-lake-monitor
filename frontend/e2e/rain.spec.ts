// Rain forecast page (B1). The API is replaced by test data here, so these tests never go online and the
// numbers below are test values, not a real forecast.
import { expect, test, type Page } from '@playwright/test'
import { E2E_ADMIN } from './accounts'
import { open } from './helpers'

const day = (date: string, rain_mm: number, chance_pct: number) => ({ date, rain_mm, chance_pct })
const view = (isCurrent: boolean, ageMinutes: number) => ({
  forecast: {
    fetched_at: '2026-12-11T06:00:00+00:00', source: 'Open-Meteo forecast API (test data)', source_url: 'test',
    licence: 'test', timezone: 'Asia/Kolkata',
    lakes: [
      { lake_id: 'bellandur', name: 'Bellandur', grid_lat: 12.9, grid_lon: 77.66,
        days: [day('2026-12-11', 0, 5), day('2026-12-12', 70.2, 80), day('2026-12-13', 3, 20)] },
      { lake_id: 'hebbal', name: 'Hebbal', grid_lat: 13.04, grid_lon: 77.59,
        days: [day('2026-12-11', 0, 5), day('2026-12-12', 12, 60), day('2026-12-13', 0, 10)] },
    ],
  },
  age_minutes: ageMinutes, is_current: isCurrent, current_for_hours: 3,
  advisories: [{ lake_id: 'bellandur', name: 'Bellandur', date: '2026-12-12', rain_mm: 70.2, chance_pct: 80, category: 'Heavy' }],
  imd_bands: [{ name: 'Heavy', from_mm: 64.5 }, { name: 'Very heavy', from_mm: 115.6 }, { name: 'Extremely heavy', from_mm: 204.5 }],
  imd_reference: 'IMD SOP (2021)',
  official_sources: [{ name: 'Karnataka State Natural Disaster Monitoring Centre (KSNDMC)', url: 'https://www.ksndmc.org/' }],
})

async function serve(page: Page, body: object) {
  await page.route('**/api/weather', (r) => r.fulfill({ json: body }))
}

test('an old saved forecast is labelled as saved, never as current', async ({ page }) => {
  await serve(page, view(false, 26 * 60))
  await open(page, '/rain')
  const status = page.getByRole('status').filter({ hasText: 'forecast' }).first()
  await expect(status).toContainText('Saved forecast, not current')
  await expect(status).toContainText(/Last updated 11 Dec 2026, 11:30 (am|AM) IST \(26 h 0 min ago\)/)
  await expect(page.getByText('Current forecast')).toHaveCount(0)
  // the advisory, the table, the source and the official links are all there; the advisories make no flood claim
  await expect(page.getByRole('list', { name: 'Heavy-rain advisories' })).toContainText('Heavy rain forecast')
  await expect(page.getByRole('region', { name: 'Rain forecast table' })).toContainText('70.2 mm')
  await expect(page.getByRole('link', { name: 'Weather data by Open-Meteo.com' })).toBeVisible()
  await expect(page.getByRole('link', { name: /KSNDMC/ })).toHaveAttribute('href', 'https://www.ksndmc.org/')
  await expect(page.getByRole('list', { name: 'Heavy-rain advisories' })).not.toContainText(/flood/i)
})

test('a current forecast says when it was fetched; visitors cannot fetch', async ({ page }) => {
  await serve(page, view(true, 42))
  await open(page, '/rain')
  await expect(page.getByRole('status').filter({ hasText: 'Current forecast' })).toContainText('(42 min ago)')
  await expect(page.getByRole('button', { name: 'Fetch new forecast' })).toHaveCount(0)
  await expect(page.getByText('Analysts can fetch a new forecast.')).toBeVisible()
})

test('with no saved forecast the page says so and shows no numbers', async ({ page }) => {
  await serve(page, { ...view(false, 0), forecast: null, age_minutes: null, advisories: [] })
  await open(page, '/rain')
  await expect(page.getByText('No forecast saved yet')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Rain forecast table' })).toHaveCount(0)
})

test('a failed fetch is reported and the saved forecast stays', async ({ page }) => {
  const login = await page.request.post('/api/auth/login', {
    data: E2E_ADMIN, headers: { 'X-Requested-With': 'lakes-app' },
  })
  expect(login.ok()).toBe(true)
  await serve(page, view(false, 300))
  await page.route('**/api/weather/refresh', (r) =>
    r.fulfill({ status: 502, json: { detail: 'Open-Meteo could not be reached (ConnectError). Is the laptop online?' } }))
  await open(page, '/rain')
  await page.getByRole('button', { name: 'Fetch new forecast' }).click()
  await expect(page.getByRole('alert')).toContainText('No new forecast: Open-Meteo could not be reached')
  await expect(page.getByRole('status').filter({ hasText: 'forecast' }).first()).toContainText('Saved forecast, not current')
})
