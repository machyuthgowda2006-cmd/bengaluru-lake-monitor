// One lake's current conditions from the saved Open-Meteo reply, said as "now" only when the API says so.
import { useApi } from '../lib/api'
import { conditionsLabel, conditionsSummary, type WeatherView } from '../lib/rain'

export function WeatherNow({ lakeId }: { lakeId: string }) {
  const { data, error } = useApi<WeatherView>('/api/weather', true)
  if (error) return <p className="panel__note">Weather not available: {error}</p>
  const now = data?.forecast?.lakes.find((l) => l.lake_id === lakeId)?.now
  if (!data) return null
  if (!now) return <p className="panel__note">No weather saved for this lake yet. An analyst can fetch it on the Rain page.</p>
  return (
    <p className="panel__note weathernow" aria-label="Weather at this lake">
      <span className="weathernow__when">{conditionsLabel(data, now)}</span>{' '}
      <span className="data">{conditionsSummary(now)}</span>
    </p>
  )
}
