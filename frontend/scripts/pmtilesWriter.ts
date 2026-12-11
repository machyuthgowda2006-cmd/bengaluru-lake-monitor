// A minimal PMTiles v3 writer: one root directory (no leaves), gzip directories, tiles in tile-id order
// (clustered), identical tiles stored once. Enough for a city-sized extract; the pmtiles library only reads.
// Spec: https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md
import { gzipSync } from 'node:zlib'
import { zxyToTileId } from 'pmtiles'
import { createHash } from 'node:crypto'

export interface Tile { z: number; x: number; y: number; data: Uint8Array }
export interface Bounds { minLon: number; minLat: number; maxLon: number; maxLat: number }
interface Entry { tileId: number; offset: number; length: number; runLength: number }

const HEADER_BYTES = 127
const ROOT_LIMIT = 16384 // the root directory must fit in the first 16 KiB with the header

function varint(out: number[], n: number) {
  while (n >= 0x80) {
    out.push((n % 0x80) | 0x80)
    n = Math.floor(n / 0x80)
  }
  out.push(n)
}

export function serializeDirectory(entries: Entry[]): Uint8Array {
  const out: number[] = []
  varint(out, entries.length)
  let last = 0
  for (const e of entries) {
    varint(out, e.tileId - last)
    last = e.tileId
  }
  for (const e of entries) varint(out, e.runLength)
  for (const e of entries) varint(out, e.length)
  entries.forEach((e, i) => {
    const prev = entries[i - 1]
    varint(out, i > 0 && e.offset === prev.offset + prev.length ? 0 : e.offset + 1)
  })
  return gzipSync(Uint8Array.from(out))
}

/** Builds the whole archive in memory. Tiles are gzipped MVT (compressed here). */
export function writePmtiles(tiles: Tile[], metadata: object, bounds: Bounds, center: [number, number, number]): Uint8Array {
  const sorted = tiles.map((t) => ({ id: zxyToTileId(t.z, t.x, t.y), t })).sort((a, b) => a.id - b.id)
  for (let i = 1; i < sorted.length; i++) if (sorted[i].id === sorted[i - 1].id) throw new Error('duplicate tile')
  const blobs: Uint8Array[] = []
  const byHash = new Map<string, { offset: number; length: number }>()
  const entries: Entry[] = []
  let dataLength = 0
  for (const { id, t } of sorted) {
    const hash = createHash('sha256').update(t.data).digest('hex')
    let stored = byHash.get(hash)
    if (!stored) {
      const gz = gzipSync(t.data, { level: 9 })
      stored = { offset: dataLength, length: gz.length }
      byHash.set(hash, stored)
      blobs.push(gz)
      dataLength += gz.length
    }
    const prev = entries.at(-1)
    if (prev && prev.offset === stored.offset && prev.tileId + prev.runLength === id) prev.runLength++
    else entries.push({ tileId: id, offset: stored.offset, length: stored.length, runLength: 1 })
  }
  const root = serializeDirectory(entries)
  if (HEADER_BYTES + root.length > ROOT_LIMIT) throw new Error(`root directory too large (${root.length} B): add leaf directories`)
  const meta = gzipSync(Buffer.from(JSON.stringify(metadata)))
  const rootOffset = HEADER_BYTES
  const metaOffset = rootOffset + root.length
  const dataOffset = metaOffset + meta.length
  const zooms = tiles.map((t) => t.z)

  const out = new Uint8Array(dataOffset + dataLength)
  const v = new DataView(out.buffer)
  out.set(new TextEncoder().encode('PMTiles'), 0)
  v.setUint8(7, 3)
  const u64 = (pos: number, n: number) => v.setBigUint64(pos, BigInt(n), true)
  u64(8, rootOffset); u64(16, root.length)
  u64(24, metaOffset); u64(32, meta.length)
  u64(40, dataOffset); u64(48, 0) // no leaf directories
  u64(56, dataOffset); u64(64, dataLength)
  u64(72, tiles.length); u64(80, entries.length); u64(88, blobs.length)
  v.setUint8(96, 1) // clustered
  v.setUint8(97, 2) // gzip directories and metadata
  v.setUint8(98, 2) // gzip tiles
  v.setUint8(99, 1) // MVT
  v.setUint8(100, Math.min(...zooms)); v.setUint8(101, Math.max(...zooms))
  const e7 = (pos: number, deg: number) => v.setInt32(pos, Math.round(deg * 1e7), true)
  e7(102, bounds.minLon); e7(106, bounds.minLat); e7(110, bounds.maxLon); e7(114, bounds.maxLat)
  v.setUint8(118, center[2]); e7(119, center[0]); e7(123, center[1])
  out.set(root, rootOffset)
  out.set(meta, metaOffset)
  let pos = dataOffset
  for (const b of blobs) {
    out.set(b, pos)
    pos += b.length
  }
  return out
}
