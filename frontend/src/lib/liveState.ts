// When the header may say LIVE MONITOR: only while the browser is online and the saved weather was fetched
// from the internet within the last 15 minutes. Anything older, missing or offline says OFFLINE, with why.
// Cached, saved or demo data is never called live.
export const LIVE_WITHIN_MIN = 15

export interface LiveState { live: boolean; label: 'LIVE MONITOR' | 'OFFLINE'; reason: string }

export function liveState(ageMinutes: number | null | undefined, hasForecast: boolean, online: boolean, failed = false): LiveState {
  const off = (reason: string): LiveState => ({ live: false, label: 'OFFLINE', reason })
  if (!online) return off('This computer is offline.')
  if (failed) return off('The weather service on this computer did not answer.')
  if (!hasForecast || ageMinutes == null) return off('No weather has been fetched yet.')
  if (ageMinutes > LIVE_WITHIN_MIN) return off(`Last weather fetch ${ageText(ageMinutes)} ago; live means within ${LIVE_WITHIN_MIN} minutes.`)
  return { live: true, label: 'LIVE MONITOR', reason: `Weather fetched ${ageText(ageMinutes)} ago.` }
}

function ageText(min: number) {
  if (min < 1) return 'under a minute'
  if (min < 60) return `${Math.round(min)} min`
  const h = Math.floor(min / 60)
  return h < 48 ? `${h} h` : `${Math.floor(h / 24)} days`
}
