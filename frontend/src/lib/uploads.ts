// Lake outlines uploaded by people: user-supplied, never part of the measured results.
import { useEffect, useState } from 'react'

export interface Upload {
  upload_id: number
  name: string
  filename: string
  area_ha: number
  uploaded_by: string
  uploaded_at: string
  source: 'user-supplied'
  rings_utm: [number, number][][]
}

const CHANGED = 'uploads-changed'
export const announceUploadsChanged = () => window.dispatchEvent(new Event(CHANGED))

/** The current uploads; refetched whenever this tab adds or deletes one. */
export function useUploads() {
  const [state, setState] = useState<{ data: Upload[] | null; error: string | null }>({ data: null, error: null })
  useEffect(() => {
    let live = true
    const load = () =>
      fetch('/api/uploads')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((data: Upload[]) => live && setState({ data, error: null }))
        .catch((e: Error) => live && setState((s) => ({ data: s.data, error: e.message })))
    load()
    window.addEventListener(CHANGED, load)
    return () => {
      live = false
      window.removeEventListener(CHANGED, load)
    }
  }, [])
  return state
}
