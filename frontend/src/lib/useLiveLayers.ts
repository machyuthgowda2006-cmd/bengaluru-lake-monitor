// One shared on/off state for the live weather layers, so the map and the panel buttons agree.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { loadClouds, loadRadar, type LiveKind, type LiveLayer } from './liveLayers'

export interface LiveState {
  on: boolean
  status: 'off' | 'loading' | 'ready' | 'failed'
  layer?: LiveLayer
  problem?: string
}
export type LiveLayers = Record<LiveKind, LiveState>

const RELOAD_MS = 10 * 60_000 // both services publish a new picture about every 10 minutes

let state: LiveLayers = { radar: { on: false, status: 'off' }, clouds: { on: false, status: 'off' } }
const listeners = new Set<() => void>()
const timers: Partial<Record<LiveKind, ReturnType<typeof setInterval>>> = {}

function set(kind: LiveKind, next: LiveState) {
  state = { ...state, [kind]: next }
  listeners.forEach((fn) => fn())
}

async function load(kind: LiveKind) {
  try {
    const layer = kind === 'radar' ? await loadRadar(fetch) : await loadClouds(fetch, new Date())
    if (state[kind].on) set(kind, { on: true, status: 'ready', layer })
  } catch (e) {
    // Offline, blocked or a changed reply: say so; never fall back to an older picture.
    const problem = e instanceof TypeError ? 'Could not reach the service. This layer needs internet.' : (e as Error).message
    if (state[kind].on) set(kind, { on: true, status: 'failed', problem })
  }
}

export function setLiveLayer(kind: LiveKind, on: boolean) {
  clearInterval(timers[kind])
  delete timers[kind]
  if (!on) return set(kind, { on: false, status: 'off' })
  set(kind, { on: true, status: 'loading' })
  void load(kind)
  timers[kind] = setInterval(() => void load(kind), RELOAD_MS)
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

export function useLiveLayers(): LiveLayers {
  return useSyncExternalStore(subscribe, () => state)
}

/** The current time, updated each minute, so "12 min ago" keeps counting. */
export function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
  return now
}
