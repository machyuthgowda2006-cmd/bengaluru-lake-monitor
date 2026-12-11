// Offline demo and app health: every page works with all non-local requests blocked, and no page
// logs a console error, fails a request, or gets an HTTP error from the API.
import { expect, test } from '@playwright/test'
import { open, OTHER_ROUTES, ROUTES, trackNetwork } from './helpers'

for (const route of [...ROUTES, ...OTHER_ROUTES]) {
  test(`${route} works offline with no console, request or API errors`, async ({ page }) => {
    const external: string[] = []
    const problems: string[] = []
    await page.route('**/*', (r) => {
      const host = new URL(r.request().url()).hostname
      if (host === 'localhost' || host === '127.0.0.1') return r.continue()
      external.push(r.request().url())
      return r.abort('internetdisconnected')
    })
    page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`))
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`))
    page.on('requestfailed', (r) => {
      // Dev-only: React StrictMode runs each data effect twice and the first fetch is cancelled.
      if (r.failure()?.errorText === 'net::ERR_ABORTED' && new URL(r.url()).pathname.startsWith('/api/')) return
      // The street map cancels tile reads it no longer needs once the camera moves on: normal, not a fault.
      if (r.failure()?.errorText === 'net::ERR_ABORTED' && new URL(r.url()).pathname === '/map/bengaluru.pmtiles') return
      problems.push(`failed: ${r.url()} ${r.failure()?.errorText}`)
    })
    page.on('response', (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()}: ${r.url()}`))
    const network = trackNetwork(page)
    await open(page, route)
    await network.settled()
    expect(external, 'the app asked for something outside this laptop').toEqual([])
    expect(problems).toEqual([])
  })
}
