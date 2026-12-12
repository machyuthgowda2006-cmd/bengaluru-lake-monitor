// Cyclones near India from GDACS: the shape GET /api/cyclones returns. Shown word for word, never re-rated here.
import { useEffect, useState } from 'react'
import { getJSON } from './api'

export interface Storm {
  event_id: number
  episode_id: number
  name: string
  alert_level: string | null
  /** GDACS's own "current" flag at the time the list was fetched */
  active: boolean
  from: string | null
  to: string | null
  updated: string | null
  countries: string | null
  severity_text: string | null
  point: [number, number]
  track: [number, number][][]
  track_problem?: string
  track_source: string | null
  closest_km: number
  report_url: string
}
export interface CycloneView {
  source: string
  source_site: string
  terms: string
  official_sources: { name: string; url: string }[]
  current_for_hours: number
  saved: { fetched_at: string; listed_worldwide: number; storms: Storm[] } | null
  age_minutes: number | null
  is_current: boolean
  refreshed?: boolean
}

// One shared copy, so the map and the Rain page agree and a new check updates both.
let latest: CycloneView | null = null
const listeners = new Set<(v: CycloneView | null) => void>()

export function publishCyclones(v: CycloneView) {
  latest = v
  listeners.forEach((fn) => fn(v))
}

export function useCyclones(): CycloneView | null {
  const [v, setV] = useState(latest)
  useEffect(() => {
    listeners.add(setV)
    if (!latest) getJSON<CycloneView>('/api/cyclones').then(publishCyclones).catch((e) => console.warn('Cyclones not shown on the map:', e))
    return () => void listeners.delete(setV)
  }, [])
  return v
}

/** "1 – 3 Nov 2026" from GDACS's dates (UTC, no offset given). */
export function stormDates(s: Storm): string {
  const d = (iso: string | null) =>
    iso ? new Date(`${iso}Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '?'
  return `${d(s.from)} – ${d(s.to)}`
}
