import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PMTiles, type Source } from 'pmtiles'
import { writePmtiles } from '../scripts/pmtilesWriter.ts'

const memory = (bytes: Uint8Array): Source => ({
  getKey: () => 'memory',
  getBytes: async (offset, length) => ({ data: bytes.slice(offset, offset + length).buffer }),
})

test('an archive written here reads back tile for tile with the official reader', async () => {
  const same = Uint8Array.from([1, 2, 3])
  const tiles = [
    { z: 0, x: 0, y: 0, data: Uint8Array.from([9, 9]) },
    { z: 1, x: 0, y: 0, data: same },
    { z: 1, x: 1, y: 0, data: same }, // identical content is stored once
    { z: 2, x: 3, y: 1, data: Uint8Array.from([7]) },
  ]
  const bytes = writePmtiles(tiles, { name: 'test' }, { minLon: -10, minLat: -5, maxLon: 10, maxLat: 5 }, [1, 2, 2])
  const p = new PMTiles(memory(bytes))
  const h = await p.getHeader()
  assert.equal(h.minZoom, 0)
  assert.equal(h.maxZoom, 2)
  assert.equal(h.numTileContents, 3)
  assert.equal(h.clustered, true)
  for (const t of tiles) {
    const got = await p.getZxy(t.z, t.x, t.y)
    assert.deepEqual(new Uint8Array(got!.data), t.data, `${t.z}/${t.x}/${t.y}`)
  }
  assert.equal(await p.getZxy(2, 0, 0), undefined) // not in the archive
  assert.deepEqual(await p.getMetadata(), { name: 'test' })
})
