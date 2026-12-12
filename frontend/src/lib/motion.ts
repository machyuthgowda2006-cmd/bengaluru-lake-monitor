// Motion preference: the OS setting (prefers-reduced-motion) unless the user overrides it in the app.
// The choice is stored on this device and mirrored as a class on <html> for CSS.
import { useEffect, useState, useSyncExternalStore } from 'react'

type Override = 'reduce' | 'full' | null
const KEY = 'motion'

function readOverride(): Override {
  const v = localStorage.getItem(KEY)
  return v === 'reduce' || v === 'full' ? v : null
}

export function useMotionPreference() {
  const [system, setSystem] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [override, setOverride] = useState<Override>(readOverride)

  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setSystem(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const reduced = override ? override === 'reduce' : system
  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduced)
  }, [reduced])

  const setReduced = (on: boolean) => {
    const next: Override = on === system ? null : on ? 'reduce' : 'full' // matching the OS = no override
    if (next) localStorage.setItem(KEY, next)
    else localStorage.removeItem(KEY)
    setOverride(next)
  }
  return { reduced, setReduced }
}

/** True while motion is reduced (the OS setting or the app's override), for components outside the App tree's props. */
export function useReducedMotionFlag(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const observer = new MutationObserver(onChange)
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
      return () => observer.disconnect()
    },
    () => document.documentElement.classList.contains('reduce-motion'),
  )
}
