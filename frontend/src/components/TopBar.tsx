// Dashboard header: title, the honest LIVE / OFFLINE status, alerts to check, and the profile menu
// (account, Reduce motion, Replay intro).
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Bell, CircleUserRound, LogIn, Play } from 'lucide-react'
import { useApi } from '../lib/api'
import { useAlertsToCheck } from '../lib/alertCount'
import { useAuth } from '../lib/auth'
import { liveState } from '../lib/liveState'
import type { WeatherView } from '../lib/rain'

interface Props {
  reducedMotion: boolean
  onReducedMotion: (on: boolean) => void
  /** absent when the intro cannot play (reduced motion) or is playing */
  onReplayIntro?: () => void
}

/** Re-read the saved weather every minute, and follow the browser going on- and offline. */
function useLive() {
  const [tick, setTick] = useState(0)
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60_000)
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      clearInterval(t)
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  const w = useApi<WeatherView>(`/api/weather?r=${tick}`, true)
  return liveState(w.data?.age_minutes, !!w.data?.forecast, online, !!w.error && !w.data)
}

export function TopBar({ reducedMotion, onReducedMotion, onReplayIntro }: Props) {
  const { search } = useLocation()
  const live = useLive()
  const toCheck = useAlertsToCheck()
  const { user, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)

  // the menu closes on Escape (focus back on its button) or a click elsewhere
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      btnRef.current?.focus()
    }
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(t)
  }, [notice])

  const out = async () => {
    try {
      await signOut()
      setNotice('Signed out')
    } catch (e) {
      setNotice(`Could not sign out: ${(e as Error).message}`)
    }
  }

  return (
    <header className="topbar">
      <div className="topbar__titles">
        <p className="topbar__title">Bengaluru Lake Intelligence</p>
        <p className="topbar__sub">Satellite • AI Analysis • Lake Health Monitoring</p>
      </div>
      <div className="topbar__tools">
        <p className={`livepill ${live.live ? 'is-live' : ''}`} title={live.reason} role="status">
          <span className="livepill__dot" aria-hidden="true" />
          {live.label}
          <span className="sr-only">: {live.reason}</span>
        </p>
        <Link to={{ pathname: '/alerts', search }} className="iconbtn" aria-label={toCheck ? `Alerts: ${toCheck} waiting for a check` : 'Alerts'}>
          <Bell size={19} strokeWidth={1.75} aria-hidden="true" />
          {!!toCheck && <span className="iconbtn__dot" aria-hidden="true" />}
        </Link>
        <div className="profile" ref={boxRef}>
          <button
            ref={btnRef}
            type="button"
            className="iconbtn profile__btn"
            aria-expanded={open}
            aria-controls="profile-menu"
            onClick={() => setOpen((o) => !o)}
          >
            <CircleUserRound size={22} strokeWidth={1.5} aria-hidden="true" />
            <span className="sr-only">Profile and settings</span>
          </button>
          <div id="profile-menu" className={`profile__menu ${open ? 'is-open' : ''}`} hidden={!open}>
            {user ? (
              <>
                <p className="account__who">
                  <span className="data">{user.username}</span> <span className="chip">{user.role}</span>
                </p>
                <button className="btn btn--quiet" onClick={out}>Sign out</button>
              </>
            ) : (
              <NavLink to={{ pathname: '/signin', search }} className="btn btn--quiet profile__signin" onClick={() => setOpen(false)}>
                <LogIn size={16} strokeWidth={1.75} aria-hidden="true" />
                Sign in
              </NavLink>
            )}
            <button className="switch" role="switch" aria-checked={reducedMotion} onClick={() => onReducedMotion(!reducedMotion)}>
              <span className="switch__track" aria-hidden="true">
                <span className="switch__thumb" />
              </span>
              Reduce motion
            </button>
            {onReplayIntro && (
              <button className="btn btn--quiet" onClick={() => { setOpen(false); onReplayIntro() }}>
                <Play size={15} strokeWidth={1.75} aria-hidden="true" />
                Replay intro
              </button>
            )}
          </div>
          <p className="account__notice" role="status">{notice && <span key={notice}>{notice}</span>}</p>
        </div>
      </div>
    </header>
  )
}
