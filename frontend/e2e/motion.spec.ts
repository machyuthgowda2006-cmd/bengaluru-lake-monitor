// Reduced motion: the OS setting is honoured, and the in-app switch overrides it and is remembered.
import { expect, test } from '@playwright/test'
import { open, openProfile } from './helpers'

test('OS reduced-motion setting turns the app to reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, '/overview')
  await expect(page.locator('html')).toHaveClass(/reduce-motion/)
  await openProfile(page)
  await expect(page.getByRole('switch', { name: 'Reduce motion' })).toHaveAttribute('aria-checked', 'true')
})

test('the switch turns motion off and the choice survives a reload', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await open(page, '/overview')
  await openProfile(page)
  const sw = page.getByRole('switch', { name: 'Reduce motion' })
  await expect(sw).toHaveAttribute('aria-checked', 'false')
  await sw.click()
  await expect(page.locator('html')).toHaveClass(/reduce-motion/)
  await page.reload()
  await openProfile(page)
  await expect(page.getByRole('switch', { name: 'Reduce motion' })).toHaveAttribute('aria-checked', 'true')
})

test('time-lapse never starts by itself and can be paused', async ({ page }) => {
  await open(page, '/timelapse')
  const play = page.getByRole('button', { name: /Play 2017/ })
  await expect(play).toHaveAttribute('aria-pressed', 'false')
  await play.click()
  await expect(page.getByRole('button', { name: 'Pause' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByRole('button', { name: /Play 2017/ })).toBeVisible()
})
