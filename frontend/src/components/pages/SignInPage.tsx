// The login page: opens after the film and before the dashboard, for anyone not signed in.
// The look comes from the owner's "Orbital sign in" design; the accounts are this app's own (lib/auth).
// New accounts are viewers; an admin can make them analysts or admins.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AlertCircle, ArrowLeft, Eye, EyeOff, LoaderCircle, ShieldAlert } from 'lucide-react'
import { useAuth } from '../../lib/auth'
import { MIN_PASSWORD, passwordStrength, signUpProblem } from '../../lib/loginForm'
import { onRadioGroupKeyDown, radioTabIndex } from '../../lib/radioGroup'
import { SatellitePhoto } from '../SatellitePhoto'
import '../../login.css'

type View = 'in' | 'up' | 'forgot'
const PALETTES = [
  { id: 'daybreak', label: 'Daybreak' },
  { id: 'seafoam', label: 'Seafoam' },
  { id: 'iris', label: 'Iris' },
] as const

export function SignInPage() {
  const [palette, setPalette] = useState<(typeof PALETTES)[number]['id']>('daybreak')
  const [view, setView] = useState<View>('in')
  return (
    <main className="login" data-palette={palette} id="main">
      <div className="login__mesh" aria-hidden="true" />
      <div className="login__grid">
        <section className="login__panel" aria-label="Account access">
          <div className="login__top">
            <span className="login__brand">Bengaluru Lake Intelligence</span>
            {view !== 'forgot' && (
              <div className="login__tabs" role="radiogroup" aria-label="Account action" onKeyDown={onRadioGroupKeyDown}>
                {(['in', 'up'] as const).map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={view === v} tabIndex={radioTabIndex(view === v)} onClick={() => setView(v)}>
                    {v === 'in' ? 'Sign in' : 'Create account'}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="login__body">
            {view === 'forgot'
              ? <ForgotPassword onBack={() => setView('in')} onCreate={() => setView('up')} />
              : <AccountForm key={view} mode={view} onForgot={() => setView('forgot')} />}
          </div>
          <div className="login__foot">
            <span>Palette</span>
            <div role="group" aria-label="Colour palette">
              {PALETTES.map((p) => (
                <button key={p.id} type="button" aria-pressed={palette === p.id} onClick={() => setPalette(p.id)}>
                  <i className={`login__dot login__dot--${p.id}`} aria-hidden="true" />
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </section>
        <SatellitePhoto />
      </div>
    </main>
  )
}

function AccountForm({ mode, onForgot }: { mode: 'in' | 'up'; onForgot: () => void }) {
  const { signIn, signUp } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [remember, setRemember] = useState(true)
  const [shown, setShown] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isNew = mode === 'up'
  const strength = passwordStrength(password)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const name = username.trim()
    const problem = isNew
      ? signUpProblem(name, password, confirm)
      : !name ? 'Enter your username.' : !password ? 'Enter your password.' : null
    setError(problem)
    if (problem) return
    setBusy(true)
    try {
      // on success the app replaces this page with the dashboard
      await (isNew ? signUp : signIn)(name, password, remember)
    } catch (err) {
      // fetch throws a TypeError when the server cannot be reached
      setError(err instanceof TypeError ? 'Cannot reach the app server. Check that it is running, then try again.' : (err as Error).message)
      setBusy(false)
    }
  }
  const onKey = (e: KeyboardEvent) => setCapsLock(e.getModifierState('CapsLock'))

  return (
    <>
      <h1>{isNew ? 'Create account' : 'Welcome back'}</h1>
      <p className="login__lead">
        {isNew ? 'New accounts can view the lake data. An admin can give analyst rights.' : 'Sign in to open the lake monitoring dashboard.'}
      </p>
      <form onSubmit={submit} noValidate>
        <div className="login__field">
          <label htmlFor="login-username">Username</label>
          <input id="login-username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={40}
            value={username} onChange={(e) => setUsername(e.target.value)} aria-describedby={isNew ? 'login-username-hint' : undefined} />
          {isNew && <p id="login-username-hint" className="login__hint">3 to 40 letters, digits, dots, dashes or underscores.</p>}
        </div>
        <div className="login__field">
          <div className="login__row">
            <label htmlFor="login-password">Password</label>
            {!isNew && <button type="button" className="login__link" onClick={onForgot}>Forgot password?</button>}
          </div>
          <PasswordInput id="login-password" isNew={isNew} shown={shown} onToggle={() => setShown((s) => !s)} value={password}
            onChange={setPassword} onKey={onKey} onBlur={() => setCapsLock(false)} describedBy={isNew ? 'login-password-hint' : undefined} />
          {isNew && <p id="login-password-hint" className="login__hint">At least {MIN_PASSWORD} characters.</p>}
          {isNew && password && (
            <p className="login__strength" data-score={strength.score}>
              <span aria-hidden="true">{[1, 2, 3, 4].map((n) => <i key={n} className={n <= strength.score ? 'is-on' : ''} />)}</span>
              <span className="sr-only">Password strength: </span>{strength.label}
            </p>
          )}
        </div>
        {isNew && (
          <div className="login__field">
            <label htmlFor="login-confirm">Confirm password</label>
            <PasswordInput id="login-confirm" isNew shown={shown} value={confirm} onChange={setConfirm} onKey={onKey} onBlur={() => setCapsLock(false)} />
          </div>
        )}
        {capsLock && <p className="login__caps" role="status"><ShieldAlert size={14} aria-hidden="true" />Caps Lock is on</p>}
        <label className="login__check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Keep me signed in for 8 hours
        </label>
        {error && <p className="login__error" role="alert"><AlertCircle size={16} aria-hidden="true" />{error}</p>}
        <button className="login__primary" type="submit" disabled={busy} aria-busy={busy}>
          {busy && <LoaderCircle className="login__spin" size={16} aria-hidden="true" />}
          {busy ? (isNew ? 'Creating account…' : 'Signing in…') : isNew ? 'Create account' : 'Sign in'}
        </button>
      </form>
    </>
  )
}

interface PasswordInputProps {
  id: string
  isNew: boolean
  shown: boolean
  /** absent on the confirm field: the first field's button shows or hides both */
  onToggle?: () => void
  value: string
  onChange: (v: string) => void
  onKey: (e: KeyboardEvent) => void
  onBlur: () => void
  describedBy?: string
}

function PasswordInput({ id, isNew, shown, onToggle, value, onChange, onKey, onBlur, describedBy }: PasswordInputProps) {
  return (
    <div className="login__password">
      <input id={id} type={shown ? 'text' : 'password'} maxLength={200} autoComplete={isNew ? 'new-password' : 'current-password'}
        value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKey} onKeyUp={onKey} onBlur={onBlur} aria-describedby={describedBy} />
      {onToggle && (
        <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} onClick={onToggle}>
          {shown ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      )}
    </div>
  )
}

/** Accounts hold no email address, so nothing can be sent: say so, and give the way that works. */
function ForgotPassword({ onBack, onCreate }: { onBack: () => void; onCreate: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), []) // the button that opened this view is gone
  return (
    <>
      <button type="button" className="login__link login__back" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />Back to sign in</button>
      <h1 ref={heading} tabIndex={-1}>Forgot password</h1>
      <p className="login__lead">
        This app keeps no email address, so it cannot send a reset link. Create a new account instead. An admin can then
        give it the same rights as your old one.
      </p>
      <button type="button" className="login__primary" onClick={onCreate}>Create a new account</button>
    </>
  )
}
