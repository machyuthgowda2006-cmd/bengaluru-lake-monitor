// The opening flight (A1): real boundaries load offline, the flight lands on a lake, Skip and Replay work,
// and reduced motion never plays it.
import { expect, test } from '@playwright/test'
import { VIEWER_STATE } from './accounts'
import { openProfile, PAGE_BODY } from './helpers'

test('the intro loads the boundary file, lands on Bellandur, and can be replayed or skipped', async ({ page }) => {
  test.slow() // the full 10 s film, then the map in software WebGL
  const boundaries = page.waitForResponse((r) => r.url().endsWith('/map/boundaries.json'), { timeout: 60_000 })
  await page.goto('/overview')
  const skip = page.getByRole('button', { name: 'Skip intro' })
  await expect(skip).toBeVisible()
  // the opening film plays (the cleaned copy, WebM first) with its sound switch
  const film = page.getByTestId('intro-video')
  await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 20_000 }).toBeGreaterThan(0.5)
  expect(await film.evaluate((v: HTMLVideoElement) => v.currentSrc)).toMatch(/\/intro\/intro\.(webm|mp4)$/)
  await expect(page.getByRole('button', { name: /^Sound (on|off)$/ })).toBeVisible()
  const res = await boundaries // the street map starts under the film and loads India's boundaries
  expect(res.status()).toBe(200)
  const data = await res.json()
  expect(data.states).toHaveLength(36)
  expect(data.states.map((s: { name: string }) => s.name)).toContain('Karnataka')
  await expect(skip).toBeHidden({ timeout: 60_000 }) // played to the end
  await expect(page).toHaveURL(/lake=bellandur/)
  await expect(film).toHaveCount(0)

  await openProfile(page)
  const replay = page.getByRole('button', { name: 'Replay intro' })
  await replay.click()
  await expect(skip).toBeVisible()
  await skip.click()
  await expect(skip).toBeHidden()
  await openProfile(page)
  await expect(page.getByRole('button', { name: 'Replay intro' })).toBeVisible()
})

test('skipping does not choose a lake; reduced motion never plays the intro', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', storageState: VIEWER_STATE })
  const page = await ctx.newPage()
  await page.goto('/overview')
  await expect(page.locator(PAGE_BODY).first()).toBeVisible({ timeout: 45_000 })
  await expect(page.getByRole('button', { name: 'Skip intro' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Replay intro' })).toHaveCount(0)
  await expect(page).not.toHaveURL(/lake=/)
  await ctx.close()

  const ctx2 = await browser.newContext({ storageState: VIEWER_STATE })
  const p2 = await ctx2.newPage()
  await p2.goto('/overview')
  await p2.getByRole('button', { name: 'Skip intro' }).click()
  await expect(p2.locator(PAGE_BODY).first()).toBeVisible()
  await expect(p2).not.toHaveURL(/lake=/)
  await ctx2.close()
})
