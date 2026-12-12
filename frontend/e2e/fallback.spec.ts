// A laptop or browser without WebGL: the opening film still plays (a plain video), but no globe flight, no street
// map and no picture sphere: the static satellite image instead, and every page still works with no errors.
import { expect, test } from '@playwright/test'
import { openMore, PAGE_BODY, ROUTES } from './helpers'

test('without WebGL the app falls back to the static satellite image', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl/i.test(type)) return null
      return (original as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest)
    } as typeof original
  })
  const problems: string[] = []
  const mapFiles: string[] = []
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('request', (r) => /bengaluru\.pmtiles|maplibre-gl-worker/.test(r.url()) && mapFiles.push(r.url()))

  await page.goto('/map?lake=bellandur') // first visit: the film plays (it needs no WebGL); skip it
  await page.getByRole('button', { name: 'Skip to dashboard' }).click()
  const fallback = page.locator('img.fallback-map')
  await expect(fallback).toBeVisible()
  await expect(fallback).toHaveAttribute('alt', /Sentinel-2 true-colour image of the Bengaluru study area/)
  await expect(page.getByRole('button', { name: /skip/i })).toHaveCount(0)
  await expect(page.locator('[data-testid="street-map"]')).toHaveCount(0)
  await expect(page.locator('canvas')).toHaveCount(0)

  // the panels still work on every page
  const nav = page.getByRole('navigation', { name: 'Dashboard pages' })
  await openMore(page)
  for (const route of ROUTES) {
    await nav.locator(`a[href^="${route}"]`).first().click()
    await expect(page.locator(PAGE_BODY).first()).toBeVisible()
  }
  expect(mapFiles, 'the street map should not load without WebGL').toEqual([])
  expect(problems).toEqual([])
})
