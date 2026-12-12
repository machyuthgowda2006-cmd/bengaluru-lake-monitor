// The number of alerts still waiting for a human check, for the sidebar badge. It comes from
// /api/overview (alerts_needing_check: U-Net alerts whose review status is NEEDS_HUMAN_CHECK) and is
// fetched again whenever a review is saved, so the badge follows the database without a reload.
import { useEffect, useState } from 'react'
import { getJSON, type Overview } from './api'

const CHANGED = 'alerts-reviewed'

/** Call after an alert review is saved: every badge fetches the count again. */
export function notifyAlertsChanged() {
  window.dispatchEvent(new Event(CHANGED))
}

/** Alerts needing a check, or null until known (or when the count could not be loaded). */
export function useAlertsToCheck(): number | null {
  const [count, setCount] = useState<number | null>(null)
  useEffect(() => {
    let ctl = new AbortController()
    const load = () => {
      ctl.abort()
      ctl = new AbortController()
      getJSON<Overview>('/api/overview', ctl.signal)
        .then((o) => setCount(o.alerts_needing_check))
        .catch((e: Error) => {
          if (e.name !== 'AbortError') setCount(null) // no badge rather than a wrong number
        })
    }
    load()
    window.addEventListener(CHANGED, load)
    return () => {
      window.removeEventListener(CHANGED, load)
      ctl.abort()
    }
  }, [])
  return count
}
