// Water masks for ground-truth tracing: one byte per 10 m pixel (1 water, 0 not), row by row.
// Run-length form for the API: lengths alternate not-water / water, starting with not-water.

export function encodeRuns(mask: Uint8Array): number[] {
  const runs: number[] = []
  let value = 0
  let count = 0
  for (const px of mask) {
    if (px === value) count++
    else {
      runs.push(count)
      value = px
      count = 1
    }
  }
  runs.push(count)
  return runs
}

export function decodeRuns(runs: number[], size: number): Uint8Array {
  const mask = new Uint8Array(size)
  let i = 0
  runs.forEach((n, k) => {
    if (k % 2 === 1) mask.fill(1, i, Math.min(i + n, size))
    i += n
  })
  return mask
}

/** Paint a round brush of `radius` pixels along the line from a to b (pixel coordinates). */
export function paintLine(mask: Uint8Array, w: number, h: number, a: [number, number], b: [number, number], radius: number, value: 0 | 1) {
  const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])))
  for (let s = 0; s <= steps; s++) {
    const cx = a[0] + ((b[0] - a[0]) * s) / steps
    const cy = a[1] + ((b[1] - a[1]) * s) / steps
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= Math.max(radius, 0.5) ** 2 + 0.25) mask[y * w + x] = value
      }
    }
  }
}

/** Fill a polygon (pixel coordinates): every pixel whose centre is inside becomes `value` (even-odd rule). */
export function fillPolygon(mask: Uint8Array, w: number, h: number, pts: [number, number][], value: 0 | 1) {
  if (pts.length < 3) return
  for (let y = 0; y < h; y++) {
    const py = y + 0.5
    const xs: number[] = []
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i]
      const [xj, yj] = pts[j]
      if (yi > py !== yj > py) xs.push(xi + ((py - yi) * (xj - xi)) / (yj - yi))
    }
    xs.sort((p, q) => p - q)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil(xs[k] - 0.5))
      const to = Math.min(w - 1, Math.floor(xs[k + 1] - 0.5))
      if (to >= from) mask.fill(value, y * w + from, y * w + to + 1)
    }
  }
}
