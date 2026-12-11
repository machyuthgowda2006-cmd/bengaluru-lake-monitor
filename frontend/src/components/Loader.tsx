// Real loading progress: counts the textures three.js is actually fetching (no timer).
import { useProgress } from '@react-three/drei'
import { useEffect, useState } from 'react'

export function Loader() {
  const { active, loaded, total, item } = useProgress()
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!active && total > 0) setDone(true)
  }, [active, total])
  if (done) return null
  const pct = total ? loaded / total : 0
  const file = item ? item.split('/').pop() : ''
  return (
    <div className="loader" role="status" aria-live="polite">
      <p className="eyebrow">Loading imagery</p>
      <p className="loader__count data">
        {loaded} / {total || '…'} files
      </p>
      <div className="loader__bar" aria-hidden="true">
        <span style={{ transform: `scaleX(${pct})` }} />
      </div>
      <p className="loader__file data">{file}</p>
    </div>
  )
}
