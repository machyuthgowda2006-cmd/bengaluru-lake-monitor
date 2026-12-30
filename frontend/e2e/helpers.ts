import { expect, type Page } from '@playwright/test'

export const ROUTES = ['/home', '/overview', '/map', '/lakes', '/alerts', '/rain', '/telegram', '/sms', '/satellite', '/change', '/cover', '/timelapse', '/sources']
// Pages outside the main loop above (accounts, downloads, tracing), checked offline and with axe as a viewer.
export const OTHER_ROUTES = ['/reports', '/admin', '/trace'] // the login page has its own tests (login.spec.ts)
export const WIDTHS = [
  { name: 'phone', width: 320, height: 720 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
  // a 1440×900 window at 200 % browser zoom has a 720×450 CSS viewport
  { name: 'zoom 200%', width: 720, height: 450 },
  { name: 'wide', width: 1920, height: 1080 },
]

/** A page's content: its panel, or the Home dashboard (cards and panels around the map). */
export const PAGE_BODY = '.stage .panel, .stage .home'

/** Open the header's profile menu (account, Reduce motion, Replay intro) if it is closed. */
export async function openProfile(page: Page) {
  const btn = page.getByRole('button', { name: 'Profile and settings' })
  if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click()
  await expect(page.locator('#profile-menu')).toBeVisible()
}

/** Open an address signed out, with the intro already seen: the login page shows. */
export async function openLogin(page: Page, address = '/') {
  await page.addInitScript(() => sessionStorage.setItem('introSeen', '1'))
  await page.goto(address)
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
}

/** Fill in the login page and submit it. */
export async function submitLogin(page: Page, username: string, password: string) {
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

/** Create an account on the open login page; it signs in at once. */
export async function createAccount(page: Page, username: string, password: string) {
  await page.getByRole('radio', { name: 'Create account' }).click()
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
}

/** Show the eight pages under More in the sidebar if they are folded away. */
export async function openMore(page: Page) {
  const more = page.getByRole('navigation', { name: 'Dashboard pages' }).getByRole('button', { name: /More pages/ })
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click()
}

/** Open a page as a returning visitor (intro already seen) with Bellandur selected, once loading is done. */
export async function open(page: Page, route: string, query = '?lake=bellandur') {
  await page.addInitScript(() => sessionStorage.setItem('introSeen', '1'))
  await page.goto(route + query)
  await page.locator('.loader').waitFor({ state: 'detached', timeout: 45_000 }).catch(() => {})
  await page.locator(PAGE_BODY).first().waitFor()
  await expect(page, 'deep link must not redirect').toHaveURL(new RegExp(`${route}(\\?|$)`))
  await page.locator('.stage .panel[aria-label="Loading"]').waitFor({ state: 'detached' }).catch(() => {})
  await page.locator('.loading').first().waitFor({ state: 'detached' }).catch(() => {})
}

/**
 * Start counting the page's requests; `settled()` resolves once none has been in flight for `quietMs`.
 * Used instead of `networkidle`: Chromium never reports MapLibre's module worker script as finished
 * (it runs fine), so `networkidle` could wait forever. That one script is the only request skipped.
 */
export function trackNetwork(page: Page, quietMs = 500) {
  const inFlight = new Set<object>()
  let last = Date.now()
  const isMapWorker = (url: string) => /\/maplibre-gl-worker[^/]*\.mjs/.test(new URL(url).pathname)
  page.on('request', (r) => { if (!isMapWorker(r.url())) { inFlight.add(r); last = Date.now() } })
  const end = (r: object) => { if (inFlight.delete(r)) last = Date.now() }
  page.on('requestfinished', end)
  page.on('requestfailed', end)
  return {
    settled: () => expect.poll(() => inFlight.size === 0 && Date.now() - last >= quietMs,
      { message: 'network never went quiet', timeout: 30_000, intervals: [100] }).toBe(true),
  }
}
