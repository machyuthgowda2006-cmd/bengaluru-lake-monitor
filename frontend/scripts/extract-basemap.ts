// Cuts the offline street map out of a Protomaps daily build (OpenStreetMap, ODbL) by HTTP range requests:
// India at zoom 0-6, Karnataka at 7-10 and the Bengaluru city boundary's box at 11-15.
//   node scripts/extract-basemap.ts https://build.protomaps.com/YYYYMMDD.pmtiles
// Writes public/map/bengaluru.pmtiles. Run once; the app never fetches map data at runtime.
import { readFileSync, writeFileSync } from 'node:fs'
import { PMTiles } from 'pmtiles'
import { writePmtiles, type Tile } from './pmtilesWriter.ts'

type Box = [number, number, number, number] // minLon, minLat, maxLon, maxLat
const INDIA: Box = [68, 6, 98, 37.5]
const KARNATAKA: Box = [74, 11.5, 78.6, 18.5]
const OUT = new URL('../public/map/bengaluru.pmtiles', import.meta.url)

const src = process.argv[2]
if (!src?.startsWith('https://')) throw new Error('usage: node scripts/extract-basemap.ts https://build.protomaps.com/YYYYMMDD.pmtiles')

const bd = JSON.parse(readFileSync(new URL('../public/map/boundaries.json', import.meta.url), 'utf8'))
const pts: [number, number][] = bd.bengaluru.flat()
const CITY: Box = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])),
  Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]

function tilesIn([w, s, e, n]: Box, z: number): [number, number, number][] {
  const tx = (lon: number) => Math.floor(((lon + 180) / 360) * 2 ** z)
  const ty = (lat: number) => {
    const r = (lat * Math.PI) / 180
    return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z)
  }
  const out: [number, number, number][] = []
  for (let x = tx(w); x <= tx(e); x++) for (let y = ty(n); y <= ty(s); y++) out.push([z, x, y])
  return out
}

const wanted = new Map<string, [number, number, number]>()
const add = (box: Box, z0: number, z1: number) => {
  for (let z = z0; z <= z1; z++) for (const t of tilesIn(box, z)) wanted.set(t.join('/'), t)
}
add(INDIA, 0, 6)
add(KARNATAKA, 7, 10)
add(CITY, 11, 15)

const archive = new PMTiles(src)
const header = await archive.getHeader()
if (header.tileType !== 1) throw new Error('expected a vector (MVT) build')
const metadata = await archive.getMetadata()

const todo = [...wanted.values()]
const tiles: Tile[] = []
let done = 0
async function worker() {
  for (let t = todo.pop(); t; t = todo.pop()) {
    const got = await archive.getZxy(...t)
    if (got) tiles.push({ z: t[0], x: t[1], y: t[2], data: new Uint8Array(got.data) })
    if (++done % 200 === 0) console.log(`${done}/${wanted.size} tiles`)
  }
}
await Promise.all(Array.from({ length: 8 }, worker))

const bytes = writePmtiles(
  tiles,
  { ...(metadata as object), extract: { source: src, india: INDIA, karnataka: KARNATAKA, city: CITY } },
  { minLon: INDIA[0], minLat: INDIA[1], maxLon: INDIA[2], maxLat: INDIA[3] },
  [77.59, 12.97, 11],
)
writeFileSync(OUT, bytes)
console.log(`wrote ${tiles.length} tiles, ${(bytes.length / 1e6).toFixed(1)} MB to public/map/bengaluru.pmtiles`)
