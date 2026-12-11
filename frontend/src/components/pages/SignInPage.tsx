// Sign in or create an account. New accounts are viewers; an admin can make them analysts or admins.
import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../lib/auth'
import { onRadioGroupKeyDown, radioTabIndex } from '../../lib/radioGroup'

export function SignInPage() {
  const { user, signIn, signUp, signOut } = useAuth()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const { state } = useLocation() as { state: { from?: string } | null }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await (mode === 'in' ? signIn : signUp)(username.trim(), password)
      setPassword('')
      navigate(state?.from ?? '/overview', { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (user) {
    return (
      <section className="panel" aria-labelledby="signin-h">
        <p className="eyebrow">Account</p>
        <h2 id="signin-h">Signed in as {user.username}</h2>
        <p className="panel__note">Role: {user.role}.</p>
        <button className="btn" onClick={() => signOut()}>Sign out</button>
      </section>
    )
  }

  return (
    <section className="panel" aria-labelledby="signin-h">
      <p className="eyebrow">Account</p>
      <h2 id="signin-h">{mode === 'in' ? 'Sign in' : 'Create an account'}</h2>
      <div className="seg" role="radiogroup" aria-label="Account action" onKeyDown={onRadioGroupKeyDown}>
        {(['in', 'up'] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} tabIndex={radioTabIndex(mode === m)}
            className={`seg__btn ${mode === m ? 'is-active' : ''}`} onClick={() => { setMode(m); setError(null) }}>
            {m === 'in' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>
      <form className="form" onSubmit={submit} noValidate={false}>
        <label className="form__field">
          <span>Username</span>
          <input className="input" name="username" autoComplete="username" required minLength={mode === 'up' ? 3 : 1}
            maxLength={40} pattern={mode === 'up' ? '[A-Za-z0-9._\\-]+' : undefined}
            value={username} onChange={(e) => setUsername(e.target.value)} aria-describedby={mode === 'up' ? 'user-hint' : undefined} />
        </label>
        {mode === 'up' && <p id="user-hint" className="panel__note">3–40 letters, digits, dots, dashes or underscores.</p>}
        <label className="form__field">
          <span>Password</span>
          <input className="input" type="password" name="password" required minLength={mode === 'up' ? 10 : 1} maxLength={200}
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={mode === 'up' ? 'pw-hint' : undefined} />
        </label>
        {mode === 'up' && <p id="pw-hint" className="panel__note">At least 10 characters.</p>}
        {error && <p className="form__error" role="alert">{error}</p>}
        <button className="btn btn--primary" type="submit" disabled={busy} aria-busy={busy}>
          {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}
        </button>
      </form>
      <p className="panel__note">
        You only need an account to review alerts, upload outlines or trace lakes. Everything else is open.
        New accounts can view; an admin can give analyst rights.
      </p>
    </section>
  )
}
