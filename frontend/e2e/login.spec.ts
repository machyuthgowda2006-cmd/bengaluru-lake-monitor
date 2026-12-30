// Film, then the login page, then the dashboard. Everything here starts signed out, against the real API.
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { E2E_ADMIN, SIGNED_OUT } from './accounts'
import { createAccount, openLogin, openProfile, submitLogin, WIDTHS } from './helpers'

test.use({ storageState: SIGNED_OUT })

test('the film plays to its end, the login page opens, and signing in opens the dashboard', async ({ page }) => {
  test.slow() // the full film, then the map in software WebGL
  await page.goto('/')
  const film = page.getByTestId('intro-video')
  await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.5)
  await expect(page.getByLabel('Username')).toHaveCount(0) // not reachable behind the film
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible({ timeout: 60_000 })
  await expect(film).toHaveCount(0)
  await expect(page.locator('.topbar, .rail, .stage')).toHaveCount(0)
  await submitLogin(page, E2E_ADMIN.username, E2E_ADMIN.password)
  await expect(page).toHaveURL(/\/home/)
  await expect(page.locator('.stage .home')).toBeVisible()
  await expect(page.locator('.login')).toHaveCount(0)
  await page.reload() // the session holds: neither film nor login again
  await expect(page.locator('.stage .home')).toBeVisible()
})

test('Skip intro goes to the login page; a deep link opens its page after signing in', async ({ page }) => {
  await page.goto('/rain?lake=hebbal')
  await page.getByRole('button', { name: 'Skip intro' }).click()
  await submitLogin(page, E2E_ADMIN.username, E2E_ADMIN.password)
  await expect(page.locator('.stage .panel').first()).toBeVisible()
  await expect(page).toHaveURL(/\/rain\?lake=hebbal/)
})

test('the form names what is missing and sends nothing until it is right', async ({ page }) => {
  await openLogin(page)
  const posts: string[] = []
  page.on('request', (r) => r.method() === 'POST' && posts.push(r.url()))
  const alert = page.getByRole('alert')
  const submit = page.getByRole('button', { name: 'Sign in', exact: true })
  await submit.click()
  await expect(alert).toHaveText('Enter your username.')
  await page.getByLabel('Username').fill('someone')
  await submit.click()
  await expect(alert).toHaveText('Enter your password.')
  await page.getByRole('radio', { name: 'Create account' }).click()
  await page.getByLabel('Username').fill('someone')
  await page.getByLabel('Password', { exact: true }).fill('long-enough-1')
  await expect(page.locator('.login__strength')).toContainText('Good')
  await page.getByLabel('Confirm password').fill('different-one-1')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(alert).toHaveText('The two passwords do not match.')
  expect(posts).toEqual([])
  await createAccount(page, E2E_ADMIN.username, 'long-enough-1')
  await expect(alert).toHaveText('That username is taken.')
})

test('password can be shown and hidden; "Forgot password?" promises no email', async ({ page }) => {
  await openLogin(page)
  const pw = page.getByLabel('Password', { exact: true })
  await page.getByRole('button', { name: 'Show password' }).click()
  await expect(pw).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Hide password' }).click()
  await expect(pw).toHaveAttribute('type', 'password')
  await page.getByRole('button', { name: 'Forgot password?' }).click()
  await expect(page.getByRole('heading', { name: 'Forgot password' })).toBeFocused()
  await expect(page.getByText(/cannot send a reset link/)).toBeVisible()
  await page.getByRole('button', { name: 'Create a new account' }).click()
  await expect(page.getByRole('heading', { name: 'Create account' })).toBeVisible()
})

for (const remember of [true, false]) {
  test(`"Keep me signed in" ${remember ? 'on: cookie lasts 8 hours' : 'off: cookie ends with the browser'}`, async ({ page }) => {
    await openLogin(page)
    await page.getByLabel(/Keep me signed in/).setChecked(remember)
    await submitLogin(page, E2E_ADMIN.username, E2E_ADMIN.password)
    await expect(page.locator('.topbar')).toBeVisible()
    const cookie = (await page.context().cookies()).find((c) => c.name === 'lakes_session')!
    if (remember) expect(Math.abs(cookie.expires - Date.now() / 1000 - 8 * 3600)).toBeLessThan(120)
    else expect(cookie.expires).toBe(-1)
  })
}

test('server not reachable: a plain reason, and the form can be used again', async ({ page }) => {
  await openLogin(page)
  await page.route('**/api/auth/login', (r) => r.abort())
  await submitLogin(page, 'someone', 'some-password')
  await expect(page.getByRole('alert')).toContainText('Cannot reach the app server')
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled()
})

test('reduced motion: no film, a still login page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expect(page.getByTestId('intro-video')).toHaveCount(0)
  expect(await page.locator('.satcard__float').evaluate((e) => getComputedStyle(e).animationName)).toBe('none')
  await page.locator('.satcard').hover()
  expect(await page.locator('.satcard__rig').evaluate((e) => getComputedStyle(e).transform)).toBe('none')
})

test('works offline with no console or request errors', async ({ page }) => {
  const problems: string[] = []
  await page.route('**/*', (r) => {
    if (new URL(r.request().url()).hostname === 'localhost') return r.continue()
    problems.push(`external: ${r.request().url()}`)
    return r.abort()
  })
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('response', (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()}: ${r.url()}`))
  await openLogin(page)
  await expect.poll(() => page.locator('.satcard img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1200)
  expect(await page.evaluate(async () => (await document.fonts.load("600 20px Outfit")).length)).toBe(1)
  expect(problems).toEqual([])
})

for (const vp of [...WIDTHS, { name: 'small laptop', width: 1366, height: 768 }]) {
  test(`fits ${vp.name} (${vp.width}px), every control reachable`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height })
    await openLogin(page)
    for (const mode of ['Sign in', 'Create account']) {
      await page.getByRole('radio', { name: mode }).click()
      const over = await page.locator('.login').evaluate((el) => {
        const panel = el.querySelector('.login__panel')!
        return Math.max(el.scrollWidth - el.clientWidth, panel.scrollWidth - panel.clientWidth)
      })
      expect(over, `${mode} is wider than the screen`).toBeLessThanOrEqual(1)
      const submit = page.locator('.login__primary')
      await submit.scrollIntoViewIfNeeded()
      await expect(submit).toBeInViewport({ ratio: 0.98 }) // not 1: sub-pixel edges
    }
  })
}

for (const width of [1440, 375]) {
  for (const palette of ['Daybreak', 'Seafoam', 'Iris']) {
    test(`no serious accessibility issues: ${palette}, ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 850 })
      await page.emulateMedia({ reducedMotion: 'reduce' }) // audit the settled page, not a fade
      await openLogin(page)
      await page.getByRole('button', { name: palette }).click()
      for (const mode of ['Sign in', 'Create account']) {
        await page.getByRole('radio', { name: mode }).click()
        await page.locator('.login__primary').click() // with an error showing
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
        expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target)}`)).toEqual([])
      }
    })
  }
}

test('keyboard only: sign in and sign out', async ({ page }) => {
  await openLogin(page)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('radio', { name: 'Sign in' })).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.type(E2E_ADMIN.username)
  await page.keyboard.press('Tab') // Forgot password?
  await page.keyboard.press('Tab')
  await page.keyboard.type(E2E_ADMIN.password)
  await page.keyboard.press('Enter')
  await openProfile(page)
  await page.locator('#profile-menu').getByRole('button', { name: 'Sign out' }).press('Enter')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
})
