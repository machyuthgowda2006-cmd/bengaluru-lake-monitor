// Browser tests for layout, accessibility, keyboard and motion (docs/UI_UX_ACCESSIBILITY_AND_MOTION_SPEC.md).
// Uses the Edge already installed on Windows (channel 'msedge'), so no browser download is needed.
// Starts its own API (:8010) and Vite (:5174), so it never talks to whatever runs on the dev ports.
// E2E_PROD=1 tests the production build instead (run `npm run build` first): the API on :8010 serves it.
import { defineConfig } from '@playwright/test'
import { E2E_STATE_DB, VIEWER_STATE } from './e2e/accounts'

const prod = !!process.env.E2E_PROD

const api = {
  command: '..\\.venv\\Scripts\\python.exe -m uvicorn app.main:app --app-dir ../backend --host 127.0.0.1 --port 8010',
  url: 'http://127.0.0.1:8010/api/health',
  // test accounts never reach data/state.db, and the owner's real Telegram settings are never read
  env: { LAKES_STATE_DB: E2E_STATE_DB, LAKES_TELEGRAM_CONFIG: '.e2e/no-telegram.json', LAKES_TELEGRAM_BOT_TOKEN: '', LAKES_TELEGRAM_CHAT_ID: '' },
  reuseExistingServer: false, // never borrow a running API: it could be using the real state.db
  timeout: 60_000,
}
const vite = {
  command: 'npm run dev',
  url: 'http://localhost:5174',
  env: { LAKES_API: 'http://127.0.0.1:8010', LAKES_WEB_PORT: '5174' },
  reuseExistingServer: true,
  timeout: 60_000,
}

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 2,
  reporter: [['list']],
  use: {
    baseURL: prod ? 'http://localhost:8010' : 'http://localhost:5174',
    channel: 'msedge',
    storageState: VIEWER_STATE, // login.spec.ts and accounts.spec.ts start signed out instead
    // software WebGL, so the 3D scene also runs headless
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: prod ? [api] : [api, vite],
})
