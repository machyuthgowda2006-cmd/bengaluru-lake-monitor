// SMS Alert Centre in demo mode (B2), through the real UI and API with the throwaway test database.
// Nothing here can send a message: the API has no SMS provider and only accepts fake numbers.
import { expect, test, type Page } from '@playwright/test'
import { E2E_ADMIN } from './accounts'
import { open } from './helpers'

async function signInAsAdmin(page: Page) {
  const r = await page.request.post('/api/auth/login', { data: E2E_ADMIN, headers: { 'X-Requested-With': 'lakes-app' } })
  expect(r.ok()).toBe(true)
}

test('visitors see demo mode and cannot send', async ({ page }) => {
  await open(page, '/sms')
  await expect(page.getByRole('note')).toContainText('No text message is ever sent')
  await expect(page.getByRole('button', { name: 'Send test (demo)' })).toHaveCount(0)
  await expect(page.getByRole('form', { name: 'Add a demo contact' })).toHaveCount(0)
})

test('demo flow: real number refused, preview, simulated delivery, clear history', async ({ page }) => {
  await signInAsAdmin(page)
  await open(page, '/sms')
  const form = page.getByRole('form', { name: 'Add a demo contact' })

  // a real-looking number is refused and never listed
  await form.getByLabel('Name').fill('Should not save')
  await form.getByLabel('Demo number').fill('+91 98765 43210')
  await form.getByRole('button', { name: 'Add demo contact' }).click()
  await expect(form.getByRole('alert')).toContainText('Real phone numbers are never stored')
  await expect(page.getByText('+91 98765 43210')).toHaveCount(0)

  await form.getByLabel('Name').fill('Ward desk (demo)')
  await form.getByLabel('Demo number').fill('+91 00000 00007')
  await form.getByRole('button', { name: 'Add demo contact' }).click()
  await expect(page.getByRole('list', { name: 'Demo contacts' })).toContainText('+91 00000 00007')

  // preview a lake alert lead: marked demo, cautious wording, size shown
  await page.getByRole('combobox', { name: 'Message about' }).selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Preview message' }).click()
  const preview = page.getByRole('figure', { name: 'Message preview' })
  await expect(preview).toContainText('Demo mode · preview, not sent')
  await expect(preview).toContainText('DEMO - NOT SENT.')
  await expect(preview).toContainText('not proof of encroachment')
  await expect(preview).toContainText(/SMS parts? \(estimate\)/)

  // send test: recorded only, then the simulated status moves on to delivered
  await page.getByRole('combobox', { name: 'Demo contact', exact: true }).selectOption({ label: 'Ward desk (demo) (+91 00000 00007)' })
  await page.getByRole('button', { name: 'Send test (demo)' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Nothing was sent' })).toBeVisible()
  const history = page.getByRole('list', { name: 'Demo message history' })
  await expect(history).toContainText('Ward desk (demo)')
  await expect(history).toContainText('Delivered (simulated)', { timeout: 15_000 })

  // clearing asks first, then empties the demo history
  await page.getByRole('button', { name: 'Clear demo history' }).click()
  await page.getByRole('button', { name: 'Yes, clear demo history' }).click()
  await expect(page.getByText('No demo messages yet.')).toBeVisible()
  await page.getByRole('button', { name: 'Remove demo contact Ward desk (demo)' }).click()
  await expect(page.getByText('No demo contacts yet.')).toBeVisible()
})
