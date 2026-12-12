// Keyboard-only use: skip link, year radio group, map buttons, and the "View larger" dialog.
import { expect, test } from '@playwright/test'
import { open } from './helpers'

test('first Tab reaches the skip link, which moves focus to the page', async ({ page }) => {
  await open(page, '/overview')
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to page content' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(page.locator('#main')).toBeFocused()
})

test('year bar: arrow keys move the checked year and the focus', async ({ page }) => {
  await open(page, '/lakes')
  const group = page.getByRole('radiogroup', { name: 'Image year' })
  await group.getByRole('radio', { checked: true }).focus()
  const before = await group.getByRole('radio', { checked: true }).textContent()
  await page.keyboard.press('ArrowLeft')
  const after = group.getByRole('radio', { checked: true })
  await expect(after).not.toHaveText(before ?? '')
  await expect(after).toBeFocused()
  await page.keyboard.press('Home')
  await expect(group.getByRole('radio', { checked: true })).toHaveText('2017')
})

test('every control on the map page is a real, named control', async ({ page }) => {
  await open(page, '/map')
  await expect(page.locator('.stage .panel').getByRole('button', { name: /Re-centre|Reset view/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Re-centre map' })).toBeVisible() // and the map frame's
  await expect(page.getByRole('button', { name: 'Show cyclones' })).toBeVisible()
  const zoom = page.getByRole('spinbutton', { name: 'Zoom' }) // keyboard-reachable zoom: arrows step it
  await expect(zoom).toBeEnabled({ timeout: 15_000 })
  await zoom.press('ArrowUp') // must not throw or move focus away
  await expect(zoom).toBeFocused()
})

test('"View larger" dialog traps focus, closes on Esc and returns focus', async ({ page }) => {
  await open(page, '/lakes')
  const opener = page.getByRole('button', { name: /View larger.*photo and land-cover/ })
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: /Close/ })).toBeFocused()
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('dialog'))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})
