// The selected lake lives in the URL (?lake=bellandur), so it survives page changes and reloads
// and a view can be shared as a link.
import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

export function useSelectedLake(): [string | null, (id: string | null) => void] {
  const [params, setParams] = useSearchParams()
  const set = useCallback(
    (id: string | null) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (id) next.set('lake', id)
          else next.delete('lake')
          return next
        },
        { replace: true },
      ),
    [setParams],
  )
  return [params.get('lake'), set]
}
