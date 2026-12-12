// Left navigation: the lake monitor's name, nine main pages, the other eight under "More" (every page stays
// one click away), and Bengaluru's skyline at the foot. Phones: a pull-out drawer opened from the header.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Bell, Box, ChartColumn, ChevronDown, Clapperboard, CloudRain, CloudSun, Database, FileText, House, LayoutDashboard,
  Menu, MessageSquare, PenLine, Satellite, Send, Settings, Sprout, Waves, X, type LucideIcon,
} from 'lucide-react'
import { useAlertsToCheck } from '../lib/alertCount'
import { PAGES } from '../pages'
import { BengaluruSkyline, LakeLogo } from './BrandArt'

interface Item { path: string; label: string; icon: LucideIcon; hash?: string }
const page = (path: string) => PAGES.find((p) => p.path === path)!.label

/** The nine main entries, in the order of the approved design. Weather and Rainfall are two parts of the Rain page. */
const PRIMARY: Item[] = [
  { path: '/home', label: 'Home', icon: House },
  { path: '/overview', label: page('/overview'), icon: LayoutDashboard },
  { path: '/lakes', label: page('/lakes'), icon: Waves },
  { path: '/map', label: page('/map'), icon: Box },
  { path: '/rain', hash: '#weather', label: 'Weather', icon: CloudSun },
  { path: '/alerts', label: page('/alerts'), icon: Bell },
  { path: '/rain', label: 'Rainfall', icon: CloudRain },
  { path: '/reports', label: page('/reports'), icon: FileText },
  { path: '/admin', label: 'Settings', icon: Settings },
]
const MORE_ICONS: Record<string, LucideIcon> = {
  '/telegram': Send, '/sms': MessageSquare, '/satellite': Satellite, '/change': ChartColumn, '/cover': Sprout,
  '/timelapse': Clapperboard, '/sources': Database, '/trace': PenLine,
}
/** Every other page, under More. */
const MORE: Item[] = PAGES.filter((p) => !PRIMARY.some((i) => i.path === p.path)).map((p) => ({
  path: p.path, label: p.label, icon: MORE_ICONS[p.path] ?? FileText,
}))
/** Below this width the sidebar is a drawer opened from a menu button (matches the CSS breakpoint). */
const PHONE = '(max-width: 760px)'

export function Sidebar() {
  // keep the selected lake (?lake=) when moving between pages
  const { search, pathname, hash } = useLocation()
  const toCheck = useAlertsToCheck()
  const [open, setOpen] = useState(false)
  const inMore = MORE.some((i) => i.path === pathname)
  const [moreOpen, setMoreOpen] = useState(inMore)
  const navRef = useRef<HTMLElement>(null)
  const menuRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const refocusMenu = useRef(false)

  // opening a page that lives under More unfolds More (adjusted while rendering, not in an effect)
  const [wasInMore, setWasInMore] = useState(inMore)
  if (inMore !== wasInMore) {
    setWasInMore(inMore)
    if (inMore) setMoreOpen(true)
  }

  // phone drawer: Escape or a tap outside closes it, the page behind is inert and does not scroll
  // focus goes back to the menu button once the page behind is no longer inert (in the effect cleanup)
  const close = useCallback((refocus: boolean) => {
    refocusMenu.current = refocus
    setOpen(false)
  }, [])
  useEffect(() => {
    if (!open) return
    const nav = navRef.current
    const menu = menuRef.current
    const behind = [...(nav?.parentElement?.children ?? [])].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== nav && !el.classList.contains('rail-scrim'),
    )
    behind.forEach((el) => (el.inert = true))
    document.documentElement.classList.add('drawer-open')
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(true)
    }
    const phone = matchMedia(PHONE)
    const onWiden = () => {
      if (!phone.matches) close(false)
    }
    document.addEventListener('keydown', onKey)
    phone.addEventListener('change', onWiden)
    return () => {
      behind.forEach((el) => (el.inert = false))
      document.documentElement.classList.remove('drawer-open')
      if (refocusMenu.current) menu?.focus()
      refocusMenu.current = false
      document.removeEventListener('keydown', onKey)
      phone.removeEventListener('change', onWiden)
    }
  }, [open, close])

  // Weather and Rainfall share the Rain page: the #weather part lights Weather, the rest lights Rainfall
  const isActive = (i: Item) => pathname === i.path && (i.path !== '/rain' || (hash === '#weather') === (i.hash === '#weather'))

  const link = (i: Item) => {
    const active = isActive(i)
    const alerts = i.path === '/alerts' && !!toCheck
    return (
      <li key={i.label}>
        <Link
          to={{ pathname: i.path, search, hash: i.hash ?? '' }}
          className={'rail__link' + (active ? ' is-active' : '')}
          aria-current={active ? 'page' : undefined}
        >
          <i.icon className="rail__icon" size={18} strokeWidth={1.75} aria-hidden="true" />
          <span className="rail__label">{i.label}</span>
          {alerts && (
            <span className="rail__badge">
              {toCheck}
              <span className="sr-only"> to check</span>
            </span>
          )}
        </Link>
      </li>
    )
  }

  return (
    <>
      <div className="rail-bar">
        <button
          ref={menuRef}
          className="rail-bar__menu"
          aria-expanded={open}
          aria-controls="rail"
          onClick={() => setOpen(true)}
        >
          <Menu size={20} strokeWidth={1.75} aria-hidden="true" />
          <span>Menu</span>
        </button>
      </div>
      {open && <div className="rail-scrim" aria-hidden="true" onClick={() => close(true)} />}
      <nav
        id="rail"
        ref={navRef}
        className={'rail' + (open ? ' is-open' : '')}
        aria-label="Dashboard pages"
        // picking a page closes the phone drawer
        onClick={(e) => {
          if (open && (e.target as HTMLElement).closest('a')) close(false)
        }}
      >
        <button ref={closeRef} className="rail__close" onClick={() => close(true)}>
          <X size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>Close menu</span>
        </button>
        <div className="rail__brand">
          <LakeLogo />
          <h1 className="rail__title">
            Bengaluru <span>Lake Monitor</span>
          </h1>
        </div>
        <div className="rail__scroll">
          <ul className="rail__list">{PRIMARY.map(link)}</ul>
          <button
            type="button"
            className={'rail__more' + (inMore ? ' has-current' : '')}
            aria-expanded={moreOpen}
            aria-controls="nav-more"
            onClick={() => setMoreOpen((o) => !o)}
          >
            <span className="eyebrow">More pages</span>
            <span className="rail__more-count data">{MORE.length}</span>
            <ChevronDown className="rail__chev" size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <div id="nav-more" className={'rail__drawer' + (moreOpen ? ' is-open' : '')} inert={!moreOpen}>
            <ul className="rail__list">{MORE.map(link)}</ul>
          </div>
        </div>
        <div className="rail__foot">
          <BengaluruSkyline />
          <p className="rail__credit">
            Contains modified Copernicus Sentinel data 2017–2025. Lake outlines © OpenStreetMap contributors.
          </p>
        </div>
      </nav>
    </>
  )
}
