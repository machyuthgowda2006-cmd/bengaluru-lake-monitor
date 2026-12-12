// Sign up, sign in, sign out, roles and the admin page, through the real UI.
import { expect, test, type Page } from '@playwright/test'
import { E2E_ADMIN } from './accounts'
import { open, openProfile } from './helpers'

async function submitSignIn(page: Page, username: string, password: string) {
  await open(page, '/signin')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).last().click()
}

/** The sidebar's Alerts badge shows the database's count of alerts still to check (hidden at zero). */
async function expectBadgeMatchesApi(page: Page) {
  const n = (await (await page.request.get('/api/overview')).json()).alerts_needing_check as number
  const badge = page.getByRole('navigation', { name: 'Dashboard pages' }).locator('a[href^="/alerts"] .rail__badge')
  if (n > 0) await expect(badge).toHaveText(`${n} to check`)
  else await expect(badge).toHaveCount(0)
}

async function signIn(page: Page, username: string, password: string) {
  await submitSignIn(page, username, password)
  // wait for the session: the profile menu shows the user and a Sign out button once the login has completed
  await expect(page).toHaveURL(/\/overview/)
  await openProfile(page)
  await expect(page.locator('#profile-menu').getByRole('button', { name: 'Sign out' })).toBeVisible()
}

test('create an account, then sign out and back in', async ({ page }) => {
  const name = `viewer${Date.now()}`
  await open(page, '/signin')
  await page.getByRole('radio', { name: 'Create account' }).click()
  await page.getByLabel('Username').fill(name)
  await page.getByLabel('Password').fill('viewer-password-1')
  await page.getByRole('button', { name: 'Create account' }).last().click()
  const menu = page.locator('#profile-menu')
  await openProfile(page)
  await expect(menu).toContainText(name)
  await expect(menu).toContainText('viewer')
  await menu.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.locator('.profile .account__notice')).toHaveText('Signed out')
  await expect(menu.getByRole('link', { name: 'Sign in' })).toBeVisible()
  await signIn(page, name, 'viewer-password-1')
  await expect(menu).toContainText(name)
})

test('wrong password shows an error and keeps you signed out', async ({ page }) => {
  await submitSignIn(page, E2E_ADMIN.username, 'not-the-password')
  await expect(page.getByRole('alert')).toHaveText('Wrong username or password.')
  await openProfile(page)
  await expect(page.locator('#profile-menu').getByRole('link', { name: 'Sign in' })).toBeVisible()
})

test('admin page: closed to visitors, open to admins with accounts and audit log', async ({ page }) => {
  await open(page, '/admin')
  await expect(page.getByRole('heading', { name: 'Accounts and audit log' })).toBeVisible()
  await expect(page.getByText(/Admins only\. You are not signed in/)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Accounts table' })).toHaveCount(0)
  await signIn(page, E2E_ADMIN.username, E2E_ADMIN.password)
  await page.getByRole('navigation', { name: 'Dashboard pages' }).locator('a[href^="/admin"]').click()
  await expect(page.getByRole('heading', { name: 'Accounts' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Accounts table' })).toContainText(E2E_ADMIN.username)
  await expect(page.getByRole('combobox', { name: `Role of ${E2E_ADMIN.username}` })).toBeDisabled()
  await expect(page.getByRole('list', { name: 'Audit log' })).toContainText('Signed in')
})

test('an analyst reviews an alert; everyone then sees the verdict', async ({ page, browser }) => {
  test.slow() // three browser sessions, each loading the 3D scene in software WebGL
  // the admin makes a fresh account an analyst through the Admin page
  const name = `analyst${Date.now()}`
  const other = await browser.newContext()
  const p2 = await other.newPage()
  await open(p2, '/signin')
  await p2.getByRole('radio', { name: 'Create account' }).click()
  await p2.getByLabel('Username').fill(name)
  await p2.getByLabel('Password').fill('analyst-password-1')
  await p2.getByRole('button', { name: 'Create account' }).last().click()
  await openProfile(p2)
  await expect(p2.locator('#profile-menu')).toContainText(name)

  await signIn(page, E2E_ADMIN.username, E2E_ADMIN.password)
  await page.getByRole('navigation', { name: 'Dashboard pages' }).locator('a[href^="/admin"]').click()
  await page.getByRole('combobox', { name: `Role of ${name}` }).selectOption('analyst')
  await expect(page.getByRole('combobox', { name: `Role of ${name}` })).toHaveValue('analyst')

  await p2.reload()
  await p2.getByRole('navigation', { name: 'Dashboard pages' }).locator('a[href^="/alerts"]').click()
  const item = p2.locator('.alertlist__item').first()
  await item.getByRole('button', { name: 'Review this alert' }).click()
  await item.getByRole('radio', { name: 'Dismiss' }).click()
  await item.getByLabel('Note (required)').fill('Checked: desilting works (e2e test)')
  await item.getByRole('button', { name: 'Save review' }).click()
  await expect(item).toContainText('Dismissed after review')
  await expect(item).toContainText(`by ${name}`)
  await expect(item.getByRole('button', { name: 'Change review' })).toBeFocused()
  await expectBadgeMatchesApi(p2) // the badge follows the review without a reload

  // a visitor sees it too, and it is in the audit log
  const visitorContext = await browser.newContext()
  const visitor = await visitorContext.newPage()
  await open(visitor, '/alerts')
  await expect(visitor.locator('.alertlist')).toContainText('Checked: desilting works (e2e test)')
  await page.reload()
  // three sessions render the 3D scene in software at once here, so the reload can take a while
  await expect(page.getByRole('heading', { name: 'Accounts' })).toBeVisible({ timeout: 45_000 })
  await expect(page.getByRole('list', { name: 'Audit log' })).toContainText('Reviewed alert')
  // reopen it so other tests see the original state
  await item.getByRole('button', { name: 'Change review' }).click()
  await item.getByRole('radio', { name: 'Reopen' }).click()
  await item.getByLabel('Note (required)').fill('reopened by e2e test')
  await item.getByRole('button', { name: 'Save review' }).click()
  await expect(item).toContainText('Needs a ground check')
  await expectBadgeMatchesApi(p2)
  await other.close()
  await visitorContext.close()
})

test('reports: every download returns the right kind of file', async ({ page }) => {
  await open(page, '/reports')
  const files: [RegExp, string][] = [
    [/City summary/, 'bengaluru_lakes_city_report.pdf'],
    [/Yearly figures, U-Net/, 'lakes_yearly_unet_v2.csv'],
    [/Alerts with reviews/, 'alerts.csv'],
    [/Lake outlines/, 'bengaluru_lakes.geojson'],
    [/Download Bellandur report/, 'bellandur_report.pdf'],
  ]
  for (const [name, file] of files) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name }).click()])
    expect(download.suggestedFilename()).toBe(file)
    expect(await download.failure()).toBeNull()
  }
})

test('admin uploads an outline; it is listed, flagged on the map page, and can be deleted', async ({ page }) => {
  await signIn(page, E2E_ADMIN.username, E2E_ADMIN.password)
  await page.getByRole('navigation', { name: 'Dashboard pages' }).locator('a[href^="/admin"]').click()
  const form = page.getByRole('form', { name: 'Upload a lake outline' })
  await form.getByLabel('Name').fill('E2E test pond')
  await form.getByLabel(/GeoJSON file/).setInputFiles('e2e/fixtures/test-pond.geojson')
  await form.getByRole('button', { name: 'Upload outline' }).click()
  await expect(form.getByRole('status')).toContainText('Uploaded E2E test pond')
  await expect(page.getByRole('list', { name: 'Uploaded outlines' })).toContainText('user-supplied')

  await page.getByRole('navigation', { name: 'Dashboard pages' }).locator('a[href^="/map"]').click()
  await expect(page.getByText(/Dashed light-grey outlines are user-supplied uploads \(E2E test pond/)).toBeVisible()

  // a bad file gets a plain reason
  await page.getByRole('link', { name: 'Manage uploads' }).click()
  await form.getByLabel('Name').fill('Not a polygon')
  await form.getByLabel(/GeoJSON file/).setInputFiles({ name: 'p.geojson', mimeType: 'application/geo+json',
    buffer: Buffer.from('{"type":"Point","coordinates":[77.66,12.93]}') })
  await form.getByRole('button', { name: 'Upload outline' }).click()
  await expect(form.getByRole('alert')).toContainText('Polygon or MultiPolygon')

  await page.getByRole('button', { name: 'Delete E2E test pond' }).click()
  await expect(page.getByText('Deleted E2E test pond.')).toBeVisible()
})

test('ground truth: draw, save, see accuracy, and the test trace is removed afterwards', async ({ page }) => {
  await signIn(page, E2E_ADMIN.username, E2E_ADMIN.password)
  await open(page, '/trace')
  await expect(page.getByText('No traces yet')).toBeVisible()
  const canvas = page.getByRole('img', { name: /Tracing area/ })
  await canvas.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const box = (await canvas.boundingBox())!
  // the canvas itself must be what the pointer hits (nothing laid over it)
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [box.x + box.width / 2, box.y + box.height / 2])).toBe('CANVAS')
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByText(/^[1-9][\d,]* water pixels/)).toBeVisible()
  await page.getByRole('button', { name: 'Save trace' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Saved:' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Accuracy table' })).toContainText('U-Net (v2)')
  await expect(page.getByText(/From 1 traced image/)).toBeVisible()

  // coming back to the page loads the saved trace again
  await page.reload()
  await expect(page.getByText(/Saved by e2e-admin on \d{4}-\d{2}-\d{2}\. You can edit and save again\./)).toBeVisible()
  await expect(page.getByText(/^[1-9][\d,]* water pixels/)).toBeVisible()

  // remove the test trace so it never counts as ground truth
  const t = (await (await page.request.get('/api/traces')).json())[0]
  const del = await page.request.delete(`/api/traces/${t.lake_id}/${t.date}`, { headers: { 'X-Requested-With': 'lakes-app' } })
  expect(del.ok()).toBe(true)
})
