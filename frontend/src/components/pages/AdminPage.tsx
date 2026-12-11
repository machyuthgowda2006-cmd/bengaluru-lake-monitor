// Admin & settings: uploaded lake outlines (everyone sees them, analysts add them), then, for admins,
// who has which role and the audit log of sign-ins and changes.
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useApi } from '../../lib/api'
import { send, useAuth, type Role, type User } from '../../lib/auth'
import { Loading } from '../Status'
import { UploadsSection } from '../UploadsSection'

interface AuditEntry {
  audit_id: number
  at: string
  username: string | null
  action: string
  target: string | null
  detail: string | null
}

const ACTION_LABEL: Record<string, string> = {
  login: 'Signed in', logout: 'Signed out', login_failed: 'Failed sign-in', login_locked: 'Sign-in blocked (too many failures)',
  register: 'Created account', user_update: 'Changed user', alert_review: 'Reviewed alert', upload: 'Uploaded outline',
  upload_delete: 'Deleted outline', trace: 'Saved trace',
}

export function AdminPage() {
  const { user, checked } = useAuth()
  const { pathname } = useLocation()
  const [refresh, setRefresh] = useState(0)
  const isAdmin = user?.role === 'admin'
  const users = useApi<User[]>(isAdmin ? `/api/users?r=${refresh}` : null)
  const log = useApi<AuditEntry[]>(isAdmin ? `/api/audit?limit=100&r=${refresh}` : null)
  const [error, setError] = useState<string | null>(null)

  if (!checked) return <section className="panel" aria-label="Admin"><Loading what="your account" /></section>
  if (!isAdmin) {
    return (
      <section className="panel panel--wide panel--scroll" aria-labelledby="admin-h">
        <p className="eyebrow">Admin &amp; settings</p>
        <h2 id="admin-h">Lake outline uploads</h2>
        <UploadsSection />
        <h3 className="subhead">Accounts and audit log</h3>
        <p className="panel__note">
          Admins only. {user ? `You are signed in as ${user.username} (${user.role}).` : 'You are not signed in.'}
        </p>
        {!user && <Link className="btn btn--primary" to="/signin" state={{ from: pathname }}>Sign in</Link>}
      </section>
    )
  }

  const update = async (u: User, change: { role?: Role; active?: boolean }) => {
    setError(null)
    try {
      await send('PATCH', `/api/users/${u.user_id}`, change)
      setRefresh((n) => n + 1)
    } catch (e) {
      setError(`${u.username}: ${(e as Error).message}`)
    }
  }

  return (
    <section className="panel panel--wide panel--scroll" aria-labelledby="admin-h">
      <p className="eyebrow">Admin &amp; settings</p>
      <h2 id="admin-h">Accounts</h2>
      {error && <p className="form__error" role="alert">{error}</p>}
      {users.loading && <Loading what="accounts" />}
      {users.data && (
        <div className="tablewrap" tabIndex={0} role="region" aria-label="Accounts table">
          <table className="datatable">
            <caption className="sr-only">Accounts, roles and status</caption>
            <thead>
              <tr><th scope="col">User</th><th scope="col">Role</th><th scope="col">Status</th></tr>
            </thead>
            <tbody>
              {users.data.map((u) => {
                const self = u.user_id === user.user_id
                return (
                  <tr key={u.user_id}>
                    <th scope="row">{u.username}{self && <span className="panel__note"> (you)</span>}</th>
                    <td>
                      <select className="select" aria-label={`Role of ${u.username}`} value={u.role} disabled={self}
                        onChange={(e) => update(u, { role: e.target.value as Role })}>
                        <option value="viewer">Viewer</option>
                        <option value="analyst">Analyst</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td>
                      <button className="btn" disabled={self} onClick={() => update(u, { active: !u.active })}
                        aria-label={`${u.active ? 'Disable' : 'Enable'} ${u.username}`}>
                        {u.active ? 'Active · Disable' : 'Disabled · Enable'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="panel__note">Viewers can look; analysts can also review alerts, upload outlines and trace; admins also manage accounts.</p>

      <h3 className="subhead">Lake outline uploads</h3>
      <UploadsSection />

      <h3 className="subhead">Audit log (latest 100)</h3>
      {log.loading && <Loading what="the audit log" />}
      {log.data && (
        <ul className="auditlist" aria-label="Audit log">
          {log.data.map((e) => (
            <li key={e.audit_id}>
              <span className="data">{e.at.replace('T', ' ').slice(0, 16)}</span>{' '}
              <strong>{ACTION_LABEL[e.action] ?? e.action}</strong>
              {e.target && <> · {e.target}</>}
              {e.username && <span className="panel__note"> by {e.username}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
