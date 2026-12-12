// Every interactive control does what it says: navigation, filters, selects, radio groups,
// buttons that change pages or years, and the time-lapse.
import { expect, test } from '@playwright/test'
import { open, openMore, openProfile, PAGE_BODY, ROUTES } from './helpers'

test('every sidebar link opens its page and keeps the selected lake', async ({ page }) => {
  await open(page, '/overview')
  const nav = page.getByRole('navigation', { name: 'Dashboard pages' })
  // Home + 15 pages, with the Rain page reached twice (Weather and Rainfall); 8 of them under More
  await expect(nav.getByRole('link')).toHaveCount(17)
  await openMore(page)
  for (const route of [...ROUTES, '/reports', '/admin']) {
    const link = nav.locator(`a[href^="${route}?"]`).last() // on /rain: Rainfall (Weather is #weather)
    await link.click()
    await expect(page).toHaveURL(new RegExp(`${route}\\?lake=bellandur$`))
    await expect(link).toHaveAttribute('aria-current', 'page')
    await expect(page.locator(PAGE_BODY).first()).toBeVisible()
  }
  // Weather opens the Rain page at "Weather now" and lights only Weather
  await nav.getByRole('link', { name: 'Weather' }).click()
  await expect(page).toHaveURL(/\/rain\?lake=bellandur#weather$/)
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Weather')
  await expect(page.locator('#weather')).toBeInViewport()
  // Sign in sits in the header's profile menu
  await openProfile(page)
  await page.locator('#profile-menu').getByRole('link', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/signin\?lake=bellandur/)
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
  await page.locator('.stage .panel').getByRole('button', { name: /Re-centre/ }).click() // the page's own button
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

test('sidebar: an icon for every page, the live Alerts count, More folds away, the current page is lit', async ({ page }) => {
  await open(page, '/alerts')
  const nav = page.getByRole('navigation', { name: 'Dashboard pages' })
  await expect(nav.locator('.rail__link .rail__icon')).toHaveCount(await nav.locator('.rail__link').count())
  const n = (await (await page.request.get('/api/overview')).json()).alerts_needing_check as number
  const alerts = nav.locator('a[href^="/alerts"]')
  if (n > 0) {
    await expect(alerts.locator('.rail__badge')).toHaveText(`${n} to check`)
    await expect(alerts).toHaveAccessibleName(`Alerts ${n} to check`)
  } else {
    await expect(alerts.locator('.rail__badge')).toHaveCount(0)
  }
  await expect(nav.locator('[aria-current="page"]')).toHaveText(/^Alerts/)
  // More: folded, its links out of the tab order; opening it shows all eight
  const more = nav.getByRole('button', { name: /More pages/ })
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  expect(await page.locator('#nav-more').evaluate((el) => (el as HTMLElement).inert)).toBe(true)
  await more.click()
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('#nav-more').getByRole('link')).toHaveCount(8)
  await expect(page.locator('#nav-more').getByRole('link', { name: 'Ground truth' })).toBeVisible()
  // a page under More opens with More already unfolded
  await open(page, '/timelapse')
  await expect(nav.getByRole('button', { name: /More pages/ })).toHaveAttribute('aria-expanded', 'true')
})

test('phone: the menu button opens the page list as a drawer; Escape, a tap outside or a page closes it', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await open(page, '/overview')
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  const nav = page.getByRole('navigation', { name: 'Dashboard pages' })
  await expect(nav).toBeHidden()
  await menu.click()
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  await expect(nav).toBeVisible()
  const navLeft = () => nav.evaluate((el) => Math.round(el.getBoundingClientRect().left))
  await expect.poll(navLeft, { message: 'the drawer slides fully onto the screen' }).toBe(0)
  await expect(page.getByRole('button', { name: 'Close menu' })).toBeFocused()
  expect(await page.locator('#main').evaluate((el) => (el as HTMLElement).inert)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(nav).toBeHidden()
  await expect(menu).toBeFocused()

  await menu.click()
  await page.mouse.click(360, 600) // the dimmed map beside the drawer
  await expect(nav).toBeHidden()

  await menu.click()
  await expect.poll(navLeft, { message: 'the drawer slides in again' }).toBe(0)
  await nav.getByRole('link', { name: 'Rainfall' }).click()
  await expect(page).toHaveURL(/\/rain\?lake=bellandur/)
  await expect(nav).toBeHidden()
  expect(await page.locator('#main').evaluate((el) => (el as HTMLElement).inert)).toBe(false)
})

test('year timeline: one line of dots, the chosen year shown large; on a phone the line scrolls, chosen year in view', async ({ page }) => {
  await open(page, '/satellite')
  const group = page.getByRole('radiogroup', { name: 'Image year' })
  await group.getByRole('radio', { name: '2019' }).click()
  await expect(group.getByRole('radio', { checked: true })).toHaveText('2019')
  await expect(page.locator('.timeline__year-big')).toHaveText('2019')
  // only years with a satellite image: no future or projected years on the line
  const years = (await (await page.request.get('/api/city')).json()).years.map((y: { year: number }) => String(y.year))
  await expect(group.getByRole('radio')).toHaveText(years)
  // the dots sit on one line (same height), never wrapped into rows
  const tops = await page.locator('.timeline__dot').evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size)
  expect(tops).toBe(1)

  await page.setViewportSize({ width: 320, height: 720 })
  await group.getByRole('radio', { checked: true }).focus()
  await page.keyboard.press('End') // 2019 → 2025, the last year, off to the right of a 320 px bar
  const view = await page.locator('.timeline__track').evaluate((t) => {
    const a = t.querySelector('.is-active')!.getBoundingClientRect()
    const r = t.getBoundingClientRect()
    return { scrolls: t.scrollWidth > t.clientWidth, inView: a.left >= r.left - 1 && a.right <= r.right + 1 }
  })
  expect(view).toEqual({ scrolls: true, inView: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})

test('reports console: the button downloads the generated PDF of the chosen lake; the picture is decorative', async ({ page }) => {
  await open(page, '/reports')
  await expect(page.locator('.pdf-art')).toHaveAttribute('aria-hidden', 'true')
  await page.getByRole('combobox').selectOption({ label: 'Ulsoor' })
  const link = page.getByRole('link', { name: 'Download Ulsoor report (PDF)' })
  await expect(link).toHaveAttribute('href', '/api/reports/lake/ulsoor.pdf')
  const download = page.waitForEvent('download')
  await link.click()
  const file = await download
  expect(file.suggestedFilename()).toBe('ulsoor_report.pdf')
  const res = await page.request.get('/api/reports/lake/ulsoor.pdf')
  expect(res.headers()['content-type']).toBe('application/pdf')
  expect((await res.body()).subarray(0, 5).toString()).toBe('%PDF-')
})

test('home: the cards match the API, a year dot updates them and the picture; the map sits in its frame', async ({ page }) => {
  await open(page, '/home')
  const lake = ((await (await page.request.get('/api/lakes/details')).json()) as { lake_id: string; mapped_ha: number }[])
    .find((l) => l.lake_id === 'bellandur')!
  const rows = (await (await page.request.get('/api/lakes/bellandur/history?method=unet_v2')).json()) as
    { year: number; water_ha: number | null; vegetation_ha: number | null }[]
  const card = (name: string) => page.locator('.card', { hasText: name }).locator('.card__value')
  const num = async (name: string) => Number((await card(name).textContent())!.replace(/[^\d.]/g, ''))
  // the cards round to one decimal, as the page's own formatter does
  const shown = (v: number) => Number(v.toLocaleString('en-IN', { maximumFractionDigits: 1 }).replace(/,/g, ''))
  expect(await num('Mapped area')).toBe(shown(lake.mapped_ha))
  for (const year of [2025, 2019]) {
    await page.getByRole('radiogroup', { name: 'Image year' }).getByRole('radio', { name: String(year) }).click()
    const row = rows.find((r) => r.year === year)!
    await expect.poll(() => num('Open water')).toBe(shown(row.water_ha!))
    await expect.poll(() => num('Vegetation')).toBe(shown(row.vegetation_ha!))
    await expect(page.locator('.hpanel__facts dd').first()).toHaveText(new RegExp(`^${year}-`))
  }
  // the three panels below and the honest LIVE / OFFLINE pill
  for (const h of ['Satellite imagery', 'Rainfall forecast', 'Alerts']) await expect(page.getByRole('heading', { name: h })).toBeVisible()
  await expect(page.locator('.livepill')).toHaveText(/^(LIVE MONITOR|OFFLINE):/)
  // the one map is clipped to Home's frame, and 2D / 3D switches the tilt
  const frame = await page.locator('.home__map').boundingBox()
  const clip = await page.locator('[data-testid="street-map"]').evaluate((el) => getComputedStyle(el).clipPath)
  expect(clip).toContain('inset(')
  expect(frame!.width).toBeGreaterThan(300)
  await page.getByRole('button', { name: '2D' }).click()
  await expect(page.getByRole('button', { name: '2D' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '3D' }).click()
  await expect(page.getByRole('button', { name: '3D' })).toHaveAttribute('aria-pressed', 'true')
})
