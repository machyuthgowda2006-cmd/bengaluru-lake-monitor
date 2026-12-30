// Signed-in user for the whole app. The session itself is an HttpOnly cookie the browser sends;
// this context only mirrors who it belongs to (GET /api/auth/me).
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { getJSON } from './api'

export type Role = 'viewer' | 'analyst' | 'admin'
export interface User {
  user_id: number
  username: string
  role: Role
  active: boolean
  created_at: string
}

const ROLE_ORDER: Role[] = ['viewer', 'analyst', 'admin']
export const hasRole = (user: User | null, min: Role) => !!user && ROLE_ORDER.indexOf(user.role) >= ROLE_ORDER.indexOf(min)

/** Requests that change something: JSON body plus the app header the API requires (CSRF guard). */
export async function send<T>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData // file uploads: the browser sets the multipart Content-Type
  const res = await fetch(path, {
    method,
    headers: form ? { 'X-Requested-With': 'lakes-app' } : { 'Content-Type': 'application/json', 'X-Requested-With': 'lakes-app' },
    body: body === undefined ? undefined : form ? body : JSON.stringify(body),
  })
  if (!res.ok) {
    let detail = `HTTP ${res.status}`
    try {
      const d = (await res.json()).detail
      if (typeof d === 'string') detail = d
      else if (Array.isArray(d) && d[0]?.msg) detail = d[0].msg
    } catch {
      /* not JSON */
    }
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

interface AuthState {
  user: User | null
  checked: boolean
  /** `remember`: stay signed in for the session's 8 hours; otherwise only until the browser closes. */
  signIn: (username: string, password: string, remember: boolean) => Promise<User>
  signUp: (username: string, password: string, remember: boolean) => Promise<User>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    getJSON<{ user: User | null }>('/api/auth/session')
      .then((s) => setUser(s.user))
      .catch(() => setUser(null))
      .finally(() => setChecked(true))
  }, [])

  const signIn = useCallback(async (username: string, password: string, remember: boolean) => {
    const u = await send<User>('POST', '/api/auth/login', { username, password, remember })
    setUser(u)
    return u
  }, [])
  const signUp = useCallback(async (username: string, password: string, remember: boolean) => {
    await send<User>('POST', '/api/auth/register', { username, password })
    return signIn(username, password, remember)
  }, [signIn])
  const signOut = useCallback(async () => {
    await send('POST', '/api/auth/logout')
    setUser(null)
  }, [])

  return <AuthContext.Provider value={{ user, checked, signIn, signUp, signOut }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
