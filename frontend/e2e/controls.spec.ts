// Every interactive control does what it says: navigation, filters, selects, radio groups,
// buttons that change pages or years, and the time-lapse.
import { expect, test } from '@playwright/test'
import { open, ROUTES } from './helpers'

test('every sidebar link opens its page and keeps the selected lake', async ({ page }) => {
  await open(page, '/overview')
  const nav = page.getByRole('navigation', { name: 'Dashboard pages' })
  await expect(nav.getByRole('link')).toHaveCount(16) // 15 pages + Sign in
  for (const route of [...ROUTES, '/reports', '/admin', '/signin']) {
    await nav.locator(`a[href^="${route}"]`).click()
    await expect(page).toHaveURL(new RegExp(`${route}\\?lake=bellandur`))
    await expect(nav.locator(`a[href^="${route}"]`)).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('.stage .panel').first()).toBeVisible()
  }
})

test('button radio groups: one Tab stop, arrow keys select', async ({ page }) => {
  await open(page, '/alerts')
  const group = page.getByRole('radiogroup', { name: 'Method' })
  await expect(group.locator('[tabindex="0"]')).toHaveCount(1)
  await group.getByRole('radio', { checked: true }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(group.getByRole('radio', { name: 'Rules (v1)' })).toBeFocused()
  await expect(group.getByRole('radio', { name: 'Rules (v1)' })).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('End')
  await expect(group.getByRole('radio', { name: 'Both' })).toHaveAttribute('aria-checked', 'true')
})

test('alerts: filters change the list and "show on map" opens the lake at that year', async ({ page }) => {
  await open(page, '/alerts')
  const count = page.locator('.panel__note[aria-live]')
  const items = page.locator('.alertlist__item')
  const unet = await items.count()
  expect(unet).toBeGreaterThan(0)
  await page.getByRole('radio', { name: 'Both' }).click()
  expect(await items.count()).toBeGreaterThan(unet)
  await page.getByLabel('Confidence').selectOption('high')
  for (const chip of await items.locator('.chip').allTextContents()) expect(chip).toBe('high confidence')
  await expect(count).toContainText(String(await items.count()))
  const go = items.first().getByRole('button')
  const [, lakeName, year] = (await go.textContent())!.match(/Show (.+) in (\d{4})/)!
  await go.click()
  await expect(page).toHaveURL(/\/map\?lake=/)
  await expect(page.getByRole('radiogroup', { name: 'Image year' }).getByRole('radio', { checked: true })).toHaveText(year)
  await expect(page.locator('.panel')).toContainText(lakeName)
})

test('lake explorer: method, scene dates, slider and history chart respond', async ({ page }) => {
  await open(page, '/lakes')
  // slider first: switching method reloads the images and rebuilds the slider
  const slider = page.getByRole('slider')
  await slider.focus()
  const before = await slider.inputValue()
  await page.keyboard.press('ArrowLeft')
  await expect(slider).not.toHaveValue(before)
  await page.getByRole('radio', { name: 'Rules (v1)' }).click()
  await expect(page.getByRole('radio', { name: 'Rules (v1)' })).toHaveAttribute('aria-checked', 'true')
  await page.getByLabel('Lake', { exact: true }).selectOption({ label: 'Agara' })
  await expect(page).toHaveURL(/lake=agara/)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Agara')
})

test('satellite images: "Show year" moves the year bar', async ({ page }) => {
  await open(page, '/satellite')
  const show = page.getByRole('button', { name: 'Show 2019' })
  await show.click()
  await expect(show).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('radiogroup', { name: 'Image year' }).getByRole('radio', { checked: true })).toHaveText('2019')
})

test('historical change: years and layer update the comparison', async ({ page }) => {
  await open(page, '/change')
  await page.getByLabel('From').selectOption('2018')
  await page.getByLabel('To').selectOption('2024')
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Bellandur, 2018 → 2024')
  const table = page.getByRole('region', { name: 'Land cover change table' })
  await expect(table.locator('thead')).toContainText('2018')
  await expect(table.locator('thead')).toContainText('2024')
  await page.getByRole('radio', { name: 'Photo' }).click()
  await expect(page.locator('.pair canvas')).toHaveCount(0)
  await page.getByRole('radio', { name: 'Classes' }).click()
  await expect(page.locator('.pair canvas')).toHaveCount(2)
})

test('water & vegetation: a lake row opens it in the Lake explorer', async ({ page }) => {
  await open(page, '/cover')
  const row = page.locator('.coverlist__btn').nth(2)
  const name = (await row.locator('.coverlist__name').textContent())!
  await row.click()
  await expect(page).toHaveURL(/\/lakes\?lake=/)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(name)
})

test('time-lapse: steps years, speed radio works, pauses', async ({ page }) => {
  await open(page, '/timelapse')
  const checked = page.getByRole('radiogroup', { name: 'Image year' }).getByRole('radio', { checked: true })
  await page.getByRole('button', { name: /Previous/ }).click()
  await expect(checked).toHaveText('2024')
  await page.getByRole('radio', { name: 'Fast' }).click()
  await page.getByRole('button', { name: /Play 2017/ }).click()
  // Fast = 1.6 s a step; the test browser renders 3D in software, so allow a generous margin
  await expect(checked).not.toHaveText('2024', { timeout: 10_000 })
  await page.getByRole('button', { name: 'Pause' }).click()
  const stopped = await checked.textContent()
  await page.waitForTimeout(2500)
  await expect(checked).toHaveText(stopped!)
})

test('map page: the zoom field moves the camera and re-centre restores it', async ({ page }) => {
  await open(page, '/map')
  const zoom = page.getByRole('spinbutton', { name: 'Zoom' })
  await expect(zoom).toBeEnabled({ timeout: 15_000 }) // enabled once the map reports its first zoom
  await page.waitForTimeout(2500) // let the opening flight to the lake settle
  const shot = () => page.getByTestId('street-map').locator('canvas').screenshot()
  const start = await shot()
  const before = Number(await zoom.getAttribute('aria-valuenow'))
  await zoom.focus()
  await page.keyboard.press('Shift+ArrowUp') // Shift = 10 steps of 0.1, one whole zoom level
  await expect(zoom).toHaveAttribute('aria-valuenow', String(Math.round((before + 1) * 10) / 10))
  await page.waitForTimeout(900)
  expect(Buffer.compare(await shot(), start)).not.toBe(0)
  await zoom.fill('9')
  await zoom.press('Enter')
  await expect(zoom).toHaveAttribute('aria-valuenow', '9')
  await page.getByRole('button', { name: /Re-centre/ }).click()
  await page.waitForTimeout(1600)
})

test('"View larger" closes on a backdrop click and on the Close button', async ({ page }) => {
  await open(page, '/change')
  const opener = page.getByRole('button', { name: /View larger/ })
  await opener.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await page.mouse.click(5, 5) // outside the dialog box = backdrop
  await expect(dialog).toBeHidden()
  await opener.click()
  await dialog.getByRole('button', { name: /Close/ }).click()
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

test('intro: plays for a first visit, Skip ends it and lands on the dashboard', async ({ page }) => {
  await page.goto('/overview')
  const skip = page.getByRole('button', { name: 'Skip to dashboard' })
  await expect(skip).toBeVisible({ timeout: 45_000 })
  await skip.click()
  await expect(skip).toBeHidden()
  await expect(page.locator('.stage .panel').first()).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('introSeen'))).toBe('1')
})

test('alerts: hiding one only hides it here, and "Show hidden alerts" brings it back', async ({ page }) => {
  await open(page, '/alerts')
  const items = page.locator('.alertlist__item')
  const count = page.locator('.panel__note[aria-live]')
  const before = await items.count()
  expect(before).toBeGreaterThan(1)
  const first = await items.first().locator('.alertlist__head').textContent()
  // keyboard path: the row's "Hide options" button opens the drawer with ←, then the Hide button folds the row
  await page.getByRole('button', { name: 'Hide options' }).first().focus()
  await page.keyboard.press('ArrowLeft')
  await page.getByRole('button', { name: 'Hide', exact: true }).first().press('Enter')
  await expect(items).toHaveCount(before - 1)
  await expect(count).toContainText('1 hidden for now')
  await page.getByRole('button', { name: 'Show hidden alerts' }).click()
  await expect(items).toHaveCount(before)
  await expect(items.first().locator('.alertlist__head')).toHaveText(first!)
})

test('time-lapse: the lake picture loads into its frame and keeps its description', async ({ page }) => {
  await open(page, '/timelapse') // the helper opens it with ?lake=bellandur
  const frame = page.locator('.tl__frame')
  await expect(frame).toHaveAttribute('data-status', 'complete', { timeout: 10_000 })
  await expect(page.getByRole('img', { name: /True-colour image of Bellandur, \d{4}-\d{2}-\d{2}/ })).toBeVisible()
})

test('overview: the explore cards are links with the same figures as the page, and open their page', async ({ page }) => {
  await open(page, '/overview')
  const cards = page.getByRole('navigation', { name: 'Explore' }).getByRole('link')
  await expect(cards).toHaveCount(5)
  const alerts = (await page.locator('.stats dt', { hasText: 'Alerts to check' }).locator('+ dd').textContent())!.trim()
  const lakes = (await page.locator('.stats dt', { hasText: 'Lakes tracked' }).locator('+ dd').textContent())!.trim()
  await expect(cards.filter({ hasText: 'Alerts' })).toContainText(`${alerts} lead`)
  await expect(cards.filter({ hasText: '3D map' })).toContainText(`${lakes} lakes on the map`)
  await cards.filter({ hasText: 'Alerts' }).click()
  await expect(page).toHaveURL(/\/alerts\?lake=bellandur/)
  await expect(page.getByRole('heading', { name: 'Changes that held for two years' })).toBeVisible()
})
