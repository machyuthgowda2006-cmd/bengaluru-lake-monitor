// The street map's style, entirely offline: OpenStreetMap vector tiles from public/map/bengaluru.pmtiles,
// label glyphs and icons from public/map, drawn with the Protomaps dark flavour.
import { layers, namedFlavor } from '@protomaps/basemaps'
import type { StyleSpecification } from 'maplibre-gl'

export const BASEMAP = 'protomaps'
/**
 * Our layers go above the street lines and under the labels: inside the study area the year's image is the
 * ground (dark road lines over it hid it), and place and street names still read on top.
 */
export const UNDER_LABELS = 'address_label'

const SPACE = '#050b16' // the globe scene's background, so the hand-off shows no seam

export function mapStyle(origin: string): StyleSpecification {
  const base = layers(BASEMAP, namedFlavor('dark'), { lang: 'en' }).filter(
    // OpenStreetMap borders differ from India's official map; the Natural Earth India edition is drawn instead.
    // The flat building fill is replaced by height-extruded buildings at street zoom.
    (l) => !l.id.startsWith('boundaries') && l.id !== 'buildings',
  )
  return {
    version: 8,
    glyphs: `${origin}/map/glyphs/{fontstack}/{range}.pbf`,
    sprite: `${origin}/map/sprites/dark`,
    sources: { [BASEMAP]: { type: 'vector', url: `pmtiles://${origin}/map/bengaluru.pmtiles` } },
    layers: base,
    // tilted views fade into the same deep blue as space, instead of ending at a hard edge
    sky: {
      'sky-color': SPACE,
      'horizon-color': '#0d1a2e',
      'fog-color': SPACE,
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.4,
      'fog-ground-blend': 0.55,
      'atmosphere-blend': 0,
    },
  }
}

/** The four land-cover classes, as in the legend (index.css --water, --vegetation, --built, --dry). */
export const CLASS_RGB: [number, number, number][] = [
  [47, 128, 224],
  [93, 187, 108],
  [185, 166, 140],
  [217, 137, 74],
]

/**
 * The class map PNG stores a code per pixel (0-3 classes, 254 cloud, 255 no data). Colour it once in the
 * browser, keeping clouds and gaps transparent, so the map can show it as an ordinary image.
 */
export async function colourClassMap(url: string): Promise<string> {
  const img = new Image()
  img.src = url
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })
  if (!ctx) throw new Error('no 2D canvas')
  ctx.drawImage(img, 0, 0)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const px = data.data
  for (let i = 0; i < px.length; i += 4) {
    const rgb = CLASS_RGB[px[i]]
    if (rgb) [px[i], px[i + 1], px[i + 2], px[i + 3]] = [rgb[0], rgb[1], rgb[2], 255]
    else px[i + 3] = 0
  }
  ctx.putImageData(data, 0, 0)
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('could not encode the class map')
  return URL.createObjectURL(blob)
}
