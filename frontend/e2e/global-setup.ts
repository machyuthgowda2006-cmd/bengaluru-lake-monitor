// Fresh throwaway state database for each run, with one test-only admin. Never touches data/state.db.
import { execFileSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { E2E_ADMIN, E2E_STATE_DB } from './accounts'

export default function globalSetup() {
  rmSync(E2E_STATE_DB, { force: true })
  execFileSync('..\\.venv\\Scripts\\python.exe', ['-c',
    'import sys; from app.accounts import create_user; create_user(sys.argv[1], sys.argv[2], "admin")',
    E2E_ADMIN.username, E2E_ADMIN.password],
  { cwd: '../backend', env: { ...process.env, LAKES_STATE_DB: E2E_STATE_DB } })
}
