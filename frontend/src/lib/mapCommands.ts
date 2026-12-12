import { useSyncExternalStore } from 'react'
// Buttons in the page panels steer the 3D camera through this channel, so every map action that
// needs a mouse (zoom, reset) also has a keyboard-reachable control.
export type MapCommand = 'zoomIn' | 'zoomOut' | 'reset' | 'cyclones'

export const mapCommands = new EventTarget()

export function sendMapCommand(cmd: MapCommand) {
  mapCommands.dispatchEvent(new CustomEvent<MapCommand>('command', { detail: cmd }))
}

/** Zoom range the panel's zoom field offers: whole region (8) to street level (16, the map's limit). */
export const ZOOM_RANGE = { min: 8, max: 16 } as const

/** Ask the map to go to this zoom level (from the panel's zoom field). */
export function sendZoomTo(zoom: number) {
  mapCommands.dispatchEvent(new CustomEvent<number>('zoomTo', { detail: zoom }))
}

// The map's current zoom, reported by the map after each zoom so the panel can show it.
let currentZoom: number | null = null
const zoomListeners = new Set<() => void>()

export function reportMapZoom(zoom: number) {
  const rounded = Math.round(zoom * 10) / 10
  if (rounded === currentZoom) return
  currentZoom = rounded
  zoomListeners.forEach((listener) => listener())
}

export function useMapZoom(): number | null {
  return useSyncExternalStore(
    (onChange) => {
      zoomListeners.add(onChange)
      return () => zoomListeners.delete(onChange)
    },
    () => currentZoom,
  )
}
