import { useSyncExternalStore } from 'react'
// Buttons in the page panels and the map frame steer the map through this channel, so every map action
// that needs a mouse (zoom, reset, tilt) also has a keyboard-reachable control. The map reports back its
// zoom and tilt; the layout reports where the visible map frame is.
export type MapCommand = 'zoomIn' | 'zoomOut' | 'reset' | 'cyclones' | 'view2d' | 'view3d'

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

/** A value shared outside React state, read with a hook (map reports, layer switches, the frame). */
function shared<T>(initial: T, same: (a: T, b: T) => boolean = Object.is) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next: T) {
      if (same(value, next)) return false
      value = next
      listeners.forEach((l) => l())
      return true
    },
    use: () =>
      useSyncExternalStore(
        (onChange) => {
          listeners.add(onChange)
          return () => listeners.delete(onChange)
        },
        () => value,
      ),
  }
}

// The map's zoom and tilt, reported after each move so the controls can show them.
const zoom = shared<number | null>(null)
export const reportMapZoom = (z: number) => zoom.set(Math.round(z * 10) / 10)
export const useMapZoom = zoom.use
export const getMapZoom = zoom.get
const pitch = shared<number | null>(null)
export const reportMapPitch = (p: number) => pitch.set(Math.round(p))
export const useMapPitch = pitch.use

// Map layers the frame's layer menu switches on and off (all on at start).
export type MapLayer = 'satellite' | 'classes' | 'buildings' | 'outlines'
export const MAP_LAYERS: { id: MapLayer; label: string }[] = [
  { id: 'satellite', label: 'Satellite image (Sentinel-2)' },
  { id: 'classes', label: 'Land-cover colours (U-Net)' },
  { id: 'outlines', label: 'Lake outlines' },
  { id: 'buildings', label: '3D buildings' },
]
const layers = shared<Record<MapLayer, boolean>>({ satellite: true, classes: true, outlines: true, buildings: true })
export const useMapLayers = layers.use
export const getMapLayers = layers.get
export function setMapLayer(id: MapLayer, on: boolean) {
  if (layers.set({ ...layers.get(), [id]: on })) mapCommands.dispatchEvent(new Event('layers'))
}

// Where the visible map frame is on screen (the map itself covers the screen and is clipped to it).
export type FrameBox = { left: number; top: number; right: number; bottom: number }
const near = (a: FrameBox | null, b: FrameBox | null) =>
  a === b || (!!a && !!b && Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1 &&
    Math.abs(a.right - b.right) < 1 && Math.abs(a.bottom - b.bottom) < 1)
const frame = shared<FrameBox | null>(null, near)
export const getMapFrame = frame.get
export const useMapFrame = frame.use
export function reportMapFrame(box: FrameBox | null) {
  if (frame.set(box)) mapCommands.dispatchEvent(new Event('frame'))
}
