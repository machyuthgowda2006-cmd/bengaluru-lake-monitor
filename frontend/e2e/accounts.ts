import { resolve } from 'node:path'

// Test-only accounts in a throwaway database (.e2e/state.db), recreated by global-setup.ts on every run.
export const E2E_STATE_DB = resolve('.e2e', 'state.db') // tests run from frontend/
export const E2E_ADMIN = { username: 'e2e-admin', password: 'e2e-admin-password' }
/** Browser state of a signed-in viewer. The default for every test, because the dashboard opens after signing in. */
export const VIEWER_STATE = resolve('.e2e', 'viewer.json')
export const SIGNED_OUT = { cookies: [], origins: [] }
