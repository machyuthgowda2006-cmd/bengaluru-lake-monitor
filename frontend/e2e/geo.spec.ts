// The opening flight (A1): real boundaries load offline, the flight lands on a lake, Skip and Replay work,
// and reduced motion never plays it.
import { expect, test } from '@playwright/test'

test('the intro loads the boundary file, lands on Bellandur, and can be replayed or skipped', async ({ page }) => {
  test.slow() // the full 16 s flight in software WebGL
  const boundaries = page.waitForResponse((r) => r.url().endsWith('/map/boundaries.json'))
  await page.goto('/overview')
  const res = await boundaries
  expect(res.status()).toBe(200)
  const data = await res.json()
  expect(data.states).toHaveLength(36)
  expect(data.states.map((s: { name: string }) => s.name)).toContain('Karnataka')

  const skip = page.getByRole('button', { name: 'Skip to dashboard' })
  await expect(skip).toBeVisible()
  await expect(skip).toBeHidden({ timeout: 60_000 }) // played to the end
  await expect(page).toHaveURL(/lake=bellandur/)

  const replay = page.getByRole('button', { name: 'Replay intro' })
  await replay.click()
  await expect(skip).toBeVisible()
  await expect(replay).toBeHidden() // no replay while playing
  await skip.click()
  await expect(skip).toBeHidden()
  await expect(page.getByRole('button', { name: 'Replay intro' })).toBeVisible()
})

test('skipping does not choose a lake; reduced motion never plays the intro', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto('/overview')
  await expect(page.locator('.stage .panel').first()).toBeVisible({ timeout: 45_000 })
  await expect(page.getByRole('button', { name: 'Skip to dashboard' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Replay intro' })).toHaveCount(0)
  await expect(page).not.toHaveURL(/lake=/)
  await ctx.close()

  const ctx2 = await browser.newContext()
  const p2 = await ctx2.newPage()
  await p2.goto('/overview')
  await p2.getByRole('button', { name: 'Skip to dashboard' }).click()
  await expect(p2.locator('.stage .panel').first()).toBeVisible()
  await expect(p2).not.toHaveURL(/lake=/)
  await ctx2.close()
})
