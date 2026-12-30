// Fresh throwaway state database for each run, with one test-only admin and a signed-in test viewer.
// Never touches data/state.db.
import { execFileSync } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { E2E_ADMIN, E2E_STATE_DB, VIEWER_STATE } from './accounts'

const SEED = `
import secrets, sys
from app.accounts import create_user, new_session, state_connect
create_user(sys.argv[1], sys.argv[2], "admin")
uid = create_user("e2e-viewer", secrets.token_urlsafe(24), "viewer")
con = state_connect()
print(new_session(con, uid))
con.commit()
`

export default function globalSetup() {
  rmSync(E2E_STATE_DB, { force: true })
  const token = execFileSync('..\\.venv\\Scripts\\python.exe', ['-c', SEED, E2E_ADMIN.username, E2E_ADMIN.password],
    { cwd: '../backend', env: { ...process.env, LAKES_STATE_DB: E2E_STATE_DB } }).toString().trim()
  const cookie = { name: 'lakes_session', value: token, domain: 'localhost', path: '/', expires: -1, httpOnly: true, secure: false, sameSite: 'Strict' }
  writeFileSync(VIEWER_STATE, JSON.stringify({ cookies: [cookie], origins: [] }))
}
