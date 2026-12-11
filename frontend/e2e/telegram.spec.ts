// Telegram alerts page. The test API reads no Telegram settings (playwright.config.ts), so nothing can be sent;
// the "connected" flow uses mocked API replies and checks the page sends exactly the previewed message.
import { expect, test, type Page } from '@playwright/test'
import { E2E_ADMIN } from './accounts'
import { open } from './helpers'

async function signInAsAdmin(page: Page) {
  const r = await page.request.post('/api/auth/login', { data: E2E_ADMIN, headers: { 'X-Requested-With': 'lakes-app' } })
  expect(r.ok()).toBe(true)
}

test('visitors cannot send', async ({ page }) => {
  await open(page, '/telegram')
  await expect(page.getByText('Sign in as an analyst or admin to send Telegram alerts.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Send/ })).toHaveCount(0)
})

test('not set up: shows the setup steps and no send button', async ({ page }) => {
  await signInAsAdmin(page)
  await open(page, '/telegram')
  await expect(page.getByRole('status').filter({ hasText: 'Not set up yet.' })).toBeVisible()
  await expect(page.getByText('app.manage telegram-setup')).toBeVisible()
  await expect(page.getByRole('button', { name: /Send/ })).toHaveCount(0)
  expect((await page.request.post('/api/telegram/test', { headers: { 'X-Requested-With': 'lakes-app' } })).status()).toBe(409)
})

test('connected (mocked): preview, send, and the sent message appears', async ({ page }) => {
  await signInAsAdmin(page)
  const sent: unknown[] = []
  const history: object[] = []
  await page.route('**/api/telegram/status*', (r) => r.fulfill({ json: { configured: true, chat_name: 'Test Owner', problem: null } }))
  await page.route('**/api/telegram/history*', (r) => r.fulfill({ json: history }))
  await page.route('**/api/telegram/send', async (r) => {
    sent.push(r.request().postDataJSON())
    const m = { message_id: 1, kind: 'alert', ref: '1', text: 'Bengaluru Lakes lead to check: mocked', sent_by: 'e2e-admin', sent_at: '2026-12-11T10:00:00+00:00' }
    history.unshift(m)
    await r.fulfill({ status: 201, json: m })
  })
  await open(page, '/telegram')
  await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toContainText('Test Owner')

  const send = page.getByRole('button', { name: 'Send to Telegram' })
  await expect(send).toBeDisabled() // nothing chosen yet
  const about = page.getByRole('combobox', { name: 'Message about' })
  const first = await about.locator('option[value^="alert|"]').first().getAttribute('value')
  await about.selectOption(first!)
  const preview = page.getByRole('figure', { name: 'Message preview' })
  await expect(preview).toContainText('not proof of encroachment') // real preview from the test API
  await expect(preview).not.toContainText('DEMO')
  await send.click()
  await expect(page.getByRole('status').filter({ hasText: 'Sent.' })).toBeVisible()
  expect(sent).toEqual([{ kind: 'alert', ref: first!.split('|')[1] }])
  await expect(page.getByRole('list', { name: 'Messages sent to Telegram' })).toContainText('mocked')
})
