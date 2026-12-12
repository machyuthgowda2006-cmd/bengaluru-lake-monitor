// Live rain radar and cloud layers on the 3D map. RainViewer and NASA GIBS are replaced by test replies,
// so nothing here goes online; the times below are test values, not real pictures.
import { expect, test, type Page } from '@playwright/test'
import { open } from './helpers'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const NOW = new Date('2026-12-12T03:52:00Z') // 9:22 am IST

function radarIndex(minutesAgo: number) {
  const time = Math.round(NOW.getTime() / 1000) - minutesAgo * 60
  return { version: '2.0', generated: time, host: 'https://tilecache.rainviewer.com', radar: { past: [{ time, path: '/v2/radar/test' }], nowcast: [] } }
}
const DOMAINS = '<Domains><DimensionDomain><ows:Identifier>time</ows:Identifier><Domain>2026-12-12/2026-12-12T03:20:00Z/PT10M</Domain><Size>1</Size></DimensionDomain></Domains>'

/** Fake both services; returns the list of URLs the page asked them for. */
async function fakeServices(page: Page, radarMinutesAgo = 7) {
  const asked: string[] = []
  await page.route('https://api.rainviewer.com/**', (r) => { asked.push(r.request().url()); return r.fulfill({ json: radarIndex(radarMinutesAgo) }) })
  await page.route('https://tilecache.rainviewer.com/**', (r) => { asked.push(r.request().url()); return r.fulfill({ body: PNG, contentType: 'image/png' }) })
  await page.route('https://gibs.earthdata.nasa.gov/**', (r) => {
    const url = r.request().url()
    asked.push(url)
    return url.endsWith('.xml') ? r.fulfill({ body: DOMAINS, contentType: 'text/xml' }) : r.fulfill({ body: PNG, contentType: 'image/png' })
  })
  return asked
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW)
})

test('the layers are off at first and nothing is fetched until one is switched on', async ({ page }) => {
  const asked = await fakeServices(page)
  await open(page, '/map')
  const radar = page.getByRole('button', { name: 'Rain radar: off' })
  await expect(radar).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText(/Needs internet\. Pictures load straight from the services below and are never saved/)).toBeVisible()
  expect(asked).toEqual([])
})

test('rain radar shows its picture time, age, colour key and credit', async ({ page }) => {
  await fakeServices(page, 7)
  await open(page, '/map')
  await page.getByRole('button', { name: 'Rain radar: off' }).click()
  const status = page.getByRole('status', { name: 'Rain radar status' })
  await expect(status).toContainText(/Rain radar at 9:15 (am|AM) IST, 7 min ago(?! \(old\))/)
  await expect(page.getByRole('list', { name: 'Rain radar colours, weak to strong' }).getByRole('listitem')).toHaveCount(6)
  await expect(status).toContainText('says nothing about flooding')
  await expect(status.getByRole('link', { name: 'Weather data by RainViewer' })).toHaveAttribute('href', 'https://www.rainviewer.com/')
  await expect(page.getByRole('button', { name: 'Rain radar: on' })).toHaveAttribute('aria-pressed', 'true')
})

test('an old radar picture is labelled old', async ({ page }) => {
  await fakeServices(page, 125)
  await open(page, '/map')
  await page.getByRole('button', { name: 'Rain radar: off' }).click()
  await expect(page.getByRole('status', { name: 'Rain radar status' })).toContainText('2 h 5 min ago (old)')
})

test('clouds use the newest listed satellite time, with the NASA credit', async ({ page }) => {
  await fakeServices(page)
  await open(page, '/map')
  await page.getByRole('button', { name: 'Clouds: off' }).click()
  const status = page.getByRole('status', { name: 'Clouds status' })
  await expect(status).toContainText(/Cloud picture at 8:50 (am|AM) IST, 32 min ago/)
  await expect(status).toContainText('Clouds are not the same as rain')
  await expect(status.getByRole('link', { name: /NASA GIBS/ })).toBeVisible()
})

test('without internet the layer says so and shows no picture; switching off clears it', async ({ page }) => {
  await page.route('https://api.rainviewer.com/**', (r) => r.abort('internetdisconnected'))
  await open(page, '/map')
  await page.getByRole('button', { name: 'Rain radar: off' }).click()
  const status = page.getByRole('status', { name: 'Rain radar status' })
  await expect(status).toContainText('Rain radar not shown. Could not reach the service. This layer needs internet.')
  await expect(status).not.toContainText('IST')
  await page.getByRole('button', { name: 'Rain radar: on' }).click()
  await expect(status).toHaveCount(0)
})
