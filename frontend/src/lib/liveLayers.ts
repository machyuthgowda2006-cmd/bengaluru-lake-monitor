// Live weather map layers: rain radar (RainViewer) and satellite clouds (NASA GIBS, Himawari).
// Both are free with no key. The viewer's browser loads them straight from those services only
// when a layer is switched on; nothing is saved, so offline the layers are simply unavailable.
// Every layer carries the time of its picture, and the page always shows that time and its age.

export type LiveKind = 'radar' | 'clouds'

export interface LiveLayer {
  kind: LiveKind
  /** When the picture was taken (UTC ISO) */
  time: string
  tiles: string[]
  /** Highest zoom the service draws; MapLibre enlarges past it */
  maxzoom: number
  credit: { text: string; url: string }
}

export class LiveLayerError extends Error {}

export const RADAR_INDEX_URL = 'https://api.rainviewer.com/public/weather-maps.json'
/** RainViewer colour scheme 2 ("Universal Blue"); options "1_0" = smoothed, no snow colours. */
const RADAR_STYLE = '2/1_0'
const RADAR_MAX_ZOOM = 7 // RainViewer's documented limit

const CLOUD_LAYER = 'Himawari_AHI_Band13_Clean_Infrared'
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best'
const CLOUD_MATRIX = 'GoogleMapsCompatible_Level6'
const CLOUD_MAX_ZOOM = 6
/**
 * Tiles (zoom/row/col) over South India and around Bengaluru. GIBS fills a new picture in tile by
 * tile, so a time is used only once all of these exist; a missing tile would look cloud-free.
 */
const CLOUD_PROBE_TILES = ['4/7/11', '6/29/45', '6/29/46', '6/30/45', '6/30/46']
const CLOUD_STEP_MIN = 10
const CLOUD_TRIES = 6

/** A picture older than this is labelled old, never "latest". */
export const STALE_MINUTES = { radar: 30, clouds: 90 } as const

export const RADAR_CREDIT = { text: 'Weather data by RainViewer', url: 'https://www.rainviewer.com/' }
export const CLOUD_CREDIT = {
  text: 'Imagery from NASA GIBS (ESDIS); Himawari satellite (JMA)',
  url: 'https://nasa-gibs.github.io/gibs-api-docs/',
}

/** Latest radar picture from RainViewer's index, or an error if the reply is not as documented. */
export function radarFromIndex(index: unknown): LiveLayer {
  const ix = index as { host?: unknown; radar?: { past?: unknown } } | null
  const past = ix?.radar?.past
  if (typeof ix?.host !== 'string' || !ix.host.startsWith('https://') || !Array.isArray(past) || past.length === 0)
    throw new LiveLayerError('Rain radar reply was not in the expected form.')
  const last = past[past.length - 1] as { time?: unknown; path?: unknown }
  if (typeof last.time !== 'number' || typeof last.path !== 'string' || !last.path.startsWith('/'))
    throw new LiveLayerError('Rain radar reply was not in the expected form.')
  return {
    kind: 'radar',
    time: new Date(last.time * 1000).toISOString(),
    tiles: [`${ix.host}${last.path}/256/{z}/{x}/{y}/${RADAR_STYLE}.png`],
    maxzoom: RADAR_MAX_ZOOM,
    credit: RADAR_CREDIT,
  }
}

/** GIBS lists available times as "start/end/PT10M" ranges; the newest is the end of the last range. */
export function newestListedTime(domainsXml: string): Date {
  const domain = /<Domain>([^<]+)<\/Domain>/.exec(domainsXml)?.[1]
  const end = domain?.split(',').pop()?.split('/')[1]
  const when = end ? new Date(end) : null
  if (!when || Number.isNaN(when.getTime())) throw new LiveLayerError('Cloud picture times were not in the expected form.')
  return when
}

export function cloudDomainsUrl(now: Date): string {
  const from = new Date(now.getTime() - 24 * 3600_000).toISOString().slice(0, 19) + 'Z'
  const to = now.toISOString().slice(0, 19) + 'Z'
  return `${GIBS}/1.0.0/${CLOUD_LAYER}/default/${CLOUD_MATRIX}/all/${from}--${to}.xml`
}

export function cloudTileUrl(time: Date, tile = '{z}/{y}/{x}'): string {
  return `${GIBS}/${CLOUD_LAYER}/default/${time.toISOString().slice(0, 19)}Z/${CLOUD_MATRIX}/${tile}.png`
}

export function cloudLayer(time: Date): LiveLayer {
  return { kind: 'clouds', time: time.toISOString(), tiles: [cloudTileUrl(time)], maxzoom: CLOUD_MAX_ZOOM, credit: CLOUD_CREDIT }
}

type Fetch = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; text(): Promise<string> }>

export async function loadRadar(get: Fetch): Promise<LiveLayer> {
  const r = await get(RADAR_INDEX_URL)
  if (!r.ok) throw new LiveLayerError(`Rain radar service answered ${r.status}.`)
  return radarFromIndex(await r.json())
}

/**
 * GIBS lists a time before every tile of it exists, so step back from the newest listed time
 * until the tiles over South India and the city are all really there.
 */
export async function loadClouds(get: Fetch, now: Date): Promise<LiveLayer> {
  const r = await get(cloudDomainsUrl(now))
  if (!r.ok) throw new LiveLayerError(`Satellite service answered ${r.status}.`)
  let t = newestListedTime(await r.text())
  for (let i = 0; i < CLOUD_TRIES; i++, t = new Date(t.getTime() - CLOUD_STEP_MIN * 60_000)) {
    const tiles = await Promise.all(CLOUD_PROBE_TILES.map((tile) => get(cloudTileUrl(t, tile))))
    if (tiles.every((tile) => tile.ok)) return cloudLayer(t)
  }
  throw new LiveLayerError('No recent cloud picture is ready yet.')
}

export function ageMinutes(iso: string, now: Date): number {
  return Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000))
}

/** "Rain radar at 9:20 am IST, 12 min ago" or "..., 2 h 5 min ago (old)". */
export function liveLabel(layer: LiveLayer, now: Date): string {
  const at = new Date(layer.time).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
  const age = ageMinutes(layer.time, now)
  const ago = age < 60 ? `${age} min ago` : `${Math.floor(age / 60)} h ${age % 60} min ago`
  const what = layer.kind === 'radar' ? 'Rain radar' : 'Cloud picture'
  return `${what} at ${at} IST, ${ago}${age > STALE_MINUTES[layer.kind] ? ' (old)' : ''}`
}
