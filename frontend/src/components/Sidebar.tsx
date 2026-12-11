import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { PAGES } from '../pages'

const GROUPS = ['Monitor', 'Analyse', 'Data'] as const

export function Sidebar({ reducedMotion, onReducedMotion, onReplayIntro }: {
  reducedMotion: boolean
  onReducedMotion: (on: boolean) => void
  /** absent when the intro cannot play (no WebGL, reduced motion) or is playing */
  onReplayIntro?: () => void
}) {
  // keep the selected lake (?lake=) when moving between pages
  const { search } = useLocation()
  const { user, signOut } = useAuth()
  const [notice, setNotice] = useState<string | null>(null)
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
    <nav className="rail" aria-label="Dashboard pages">
      <div className="rail__brand">
        <span className="rail__mark" aria-hidden="true" />
        <span>
          <h1 className="rail__title">Bengaluru Lakes</h1>
          <span className="rail__sub data">12.97°N 77.62°E</span>
        </span>
      </div>
      {GROUPS.map((g) => (
        <div key={g} className="rail__group">
          <p className="eyebrow">{g}</p>
          <ul>
            {PAGES.filter((p) => p.group === g).map((p) => (
              <li key={p.path}>
                <NavLink to={{ pathname: p.path, search }} className={({ isActive }) => 'rail__link' + (isActive ? ' is-active' : '')}>
                  {p.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="account">
        {user ? (
          <>
            <p className="account__who">
              <span className="data">{user.username}</span> <span className="chip">{user.role}</span>
            </p>
            <button className="btn btn--quiet" onClick={out}>Sign out</button>
          </>
        ) : (
          <NavLink to={{ pathname: '/signin', search }} className={({ isActive }) => 'rail__link' + (isActive ? ' is-active' : '')}>
            Sign in
          </NavLink>
        )}
        <p className="account__notice" role="status">{notice && <span key={notice}>{notice}</span>}</p>
      </div>
      <button className="switch" role="switch" aria-checked={reducedMotion} onClick={() => onReducedMotion(!reducedMotion)}>
        <span className="switch__track" aria-hidden="true">
          <span className="switch__thumb" />
        </span>
        Reduce motion
      </button>
      {onReplayIntro && (
        <button className="btn btn--quiet rail__replay" onClick={onReplayIntro}>
          Replay intro
        </button>
      )}
      <p className="rail__credit">
        Contains modified Copernicus Sentinel data 2017–2025. Lake outlines © OpenStreetMap contributors.
      </p>
    </nav>
  )
}
