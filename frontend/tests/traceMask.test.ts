import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeRuns, encodeRuns, fillPolygon, paintLine } from '../src/lib/traceMask.ts'

test('run-length encoding round-trips and starts with not-water', () => {
  const m = new Uint8Array([1, 1, 0, 0, 0, 1])
  assert.deepEqual(encodeRuns(m), [0, 2, 3, 1])
  assert.deepEqual([...decodeRuns(encodeRuns(m), 6)], [...m])
  assert.deepEqual(encodeRuns(new Uint8Array(4)), [4])
})

test('polygon fill takes pixels whose centre is inside', () => {
  const m = new Uint8Array(25)
  fillPolygon(m, 5, 5, [[1, 1], [4, 1], [4, 4], [1, 4]], 1)
  const filled = [...m].reduce((a, b) => a + b, 0)
  assert.equal(filled, 9)
  assert.equal(m[0], 0)
  assert.equal(m[1 * 5 + 1], 1)
})

test('brush paints and erases within the image only', () => {
  const m = new Uint8Array(100)
  paintLine(m, 10, 10, [0.5, 0.5], [9.5, 0.5], 0.5, 1)
  assert.equal([...m.slice(0, 10)].every((v) => v === 1), true)
  assert.equal(m[10], 0)
  paintLine(m, 10, 10, [-5, -5], [0.5, 0.5], 0.5, 0)
  assert.equal(m[0], 0)
})
