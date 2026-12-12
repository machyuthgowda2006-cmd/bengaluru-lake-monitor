// "Where next" cards on the Overview page (MagicBento from React Bits). Every figure comes from /api/overview or
// /api/city; the picture is the real Sentinel-2 city image the map already shows. Each card is a real link.
import type { CSSProperties, MouseEvent, ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useApi, type CityMeta, type Overview } from '../lib/api'
import BorderGlow from './bits/BorderGlow'
import MagicBento, { type MagicBentoItem } from './bits/MagicBento'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function OverviewCards({ data, reduced }: { data: Overview; reduced: boolean }) {
  const city = useApi<CityMeta>('/api/city')
  const navigate = useNavigate()
  const { search } = useLocation()
  const latest = city.data?.years.at(-1)
  const first = data.years[0]
  const last = data.years.at(-1)

  // Plain clicks stay in the app; Ctrl/Cmd/middle clicks open the link normally.
  const go = (path: string) => (e: MouseEvent<HTMLElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate({ pathname: path, search })
  }
  const card = (path: string, item: Omit<MagicBentoItem, 'href' | 'onClick'>): MagicBentoItem => ({
    ...item,
    id: path,
    href: `${path}${search}`,
    onClick: go(path),
  })

  const items: MagicBentoItem[] = [
    card('/alerts', {
      label: 'Alerts',
      icon: <Glyph d="M12 4l9 16H3L12 4zM12 10v4M12 17v.01" />,
      title: `${plural(data.alerts_needing_check, 'lead')} to check`,
      description: data.lakes_with_alerts.length
        ? `On ${data.lakes_with_alerts.join(', ')}. Leads to verify on the ground, not proof.`
        : 'No lake has an alert.',
      colSpan: 2,
    }),
    card('/map', {
      label: '3D map',
      icon: <Glyph d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3V7zM9 4v13M15 7v13" />,
      title: `${plural(data.lakes, 'lake')} on the map`,
      description: latest ? `Sentinel-2 picture of ${latest.date}` : 'Sentinel-2 pictures, one a year',
      image: latest?.rgb_url,
      rowSpan: 2,
    }),
    card('/timelapse', {
      label: 'Time-lapse',
      icon: <Glyph d="M12 7v5l3 2M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9z" />,
      title: `${plural(data.years.length, 'dry season')}`,
      description: `${first}–${last}, one clear picture a year`,
    }),
    card('/satellite', {
      label: 'Satellite images',
      icon: <Glyph d="M4 14l6 6M7 11l6 6M13 5l6 6-4 4-6-6 4-4zM3 21l2-2" />,
      title: `${plural(data.scenes, 'scene')}`,
      description: 'Every scene behind the results, with its cloud cover',
    }),
    card('/rain', {
      label: 'Rain',
      icon: <Glyph d="M7 15a4 4 0 0 1 .5-8A5.5 5.5 0 0 1 18 8a3.5 3.5 0 0 1 0 7M8 18l-1 2M12 18l-1 2M16 18l-1 2" />,
      title: 'Rain radar and forecast',
      description: 'Needs internet. Old readings are never shown as live.',
      colSpan: 2,
    }),
  ]

  return (
    <nav className="overview-cards" aria-label="Explore">
      <MagicBento
        items={items}
        columns={2}
        rowHeight={124}
        gap={10}
        radius={6}
        glowColor="#43d3e6"
        spotlightRadius={260}
        // BorderGlow (below) lights each card's edge toward the pointer, so MagicBento's own edge glow is off.
        enableBorderGlow={false}
        wrapCard={(cardEl) => (
          <BorderGlow
            className="overview-cards__glow"
            backgroundColor="#0a1628"
            borderRadius={6}
            glowColor="187 77 65"
            glowRadius={18}
            glowIntensity={0.9}
            edgeSensitivity={30}
            coneSpread={25}
            colors={['#43d3e6', '#2f80e0', '#5dbb6c']}
            fillOpacity={0.35}
          >
            {cardEl}
          </BorderGlow>
        )}
        clickEffect={!reduced}
        intro={!reduced}
        disableAnimations={reduced}
        style={
          {
            '--mb-surface': 'var(--hull)',
            '--mb-edge': 'var(--rule)',
            '--mb-ink': 'var(--ink)',
            '--mb-muted': 'var(--ink-dim)',
            '--mb-focus': 'var(--signal)',
          } as CSSProperties
        }
      />
    </nav>
  )
}

function Glyph({ d }: { d: string }): ReactNode {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}
