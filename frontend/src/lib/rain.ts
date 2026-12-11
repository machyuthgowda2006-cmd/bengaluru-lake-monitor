// Rain forecast (add-on B1): the shape GET /api/weather returns, and how its age is put into words.
// Rule: a forecast is only ever called current when the API says so; otherwise it is a saved copy.

export interface RainDay { date: string; rain_mm: number | null; chance_pct: number | null }
export interface RainLake { lake_id: string; name: string; grid_lat: number | null; grid_lon: number | null; days: RainDay[] }
export interface Forecast {
  fetched_at: string
  source: string
  source_url: string
  licence: string
  timezone: string
  lakes: RainLake[]
}
export interface Advisory { lake_id: string; name: string; date: string; rain_mm: number; chance_pct: number | null; category: string }
export interface WeatherView {
  forecast: Forecast | null
  age_minutes: number | null
  is_current: boolean
  current_for_hours: number
  advisories: Advisory[]
  imd_bands: { name: string; from_mm: number }[]
  imd_reference: string
  official_sources: { name: string; url: string }[]
  refreshed?: boolean
}

export function formatAge(minutes: number): string {
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return `${hours} h ${minutes % 60} min ago`
  return `${Math.floor(hours / 24)} days ago`
}

/** "11 Dec 2026, 11:30 am IST" for an ISO time. */
export function formatIST(iso: string): string {
  const s = new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })
  return `${s} IST`
}

/** "Fri, 12 Dec" for a forecast date (a calendar day in India time). */
export function formatDay(date: string): string {
  return new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short',
  })
}

export type ForecastStatus = { tone: 'none' | 'current' | 'saved'; title: string; detail: string }

export function forecastStatus(v: WeatherView): ForecastStatus {
  if (!v.forecast || v.age_minutes == null) {
    return { tone: 'none', title: 'No forecast saved yet', detail: 'An analyst can fetch one with “Fetch new forecast” while online.' }
  }
  const when = `Last updated ${formatIST(v.forecast.fetched_at)} (${formatAge(v.age_minutes)})`
  return v.is_current
    ? { tone: 'current', title: 'Current forecast', detail: when }
    : {
        tone: 'saved',
        title: 'Saved forecast, not current',
        detail: `${when}. Older than ${v.current_for_hours} hours: the weather may have changed since.`,
      }
}

export const mm = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)} mm`)
export const pct = (v: number | null) => (v == null ? '—' : `${v}%`)
