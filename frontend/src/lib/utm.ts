// UTM zone 43N (EPSG:32643, the study area's grid) to longitude/latitude on WGS 84, by the Krüger series
// (Karney 2011, three terms: well under a millimetre inside the zone). Used for uploads and image corners;
// lake outlines already arrive as longitude/latitude.
const a = 6378137
const f = 1 / 298.257223563
const n = f / (2 - f)
const A = (a / (1 + n)) * (1 + n ** 2 / 4 + n ** 4 / 64)
const beta = [n / 2 - (2 / 3) * n ** 2 + (37 / 96) * n ** 3, n ** 2 / 48 + n ** 3 / 15, (17 / 480) * n ** 3]
const delta = [2 * n - (2 / 3) * n ** 2 - 2 * n ** 3, (7 / 3) * n ** 2 - (8 / 5) * n ** 3, (56 / 15) * n ** 3]
const K0 = 0.9996
const LON0 = 75 // zone 43 central meridian

export function utmToLonLat(easting: number, northing: number): [number, number] {
  const xi = northing / (K0 * A)
  const eta = (easting - 500000) / (K0 * A)
  let xi1 = xi
  let eta1 = eta
  beta.forEach((b, i) => {
    const j = 2 * (i + 1)
    xi1 -= b * Math.sin(j * xi) * Math.cosh(j * eta)
    eta1 -= b * Math.cos(j * xi) * Math.sinh(j * eta)
  })
  const chi = Math.asin(Math.sin(xi1) / Math.cosh(eta1))
  let phi = chi
  delta.forEach((d, i) => (phi += d * Math.sin(2 * (i + 1) * chi)))
  const lon = LON0 + (Math.atan2(Math.sinh(eta1), Math.cos(xi1)) * 180) / Math.PI
  return [lon, (phi * 180) / Math.PI]
}
