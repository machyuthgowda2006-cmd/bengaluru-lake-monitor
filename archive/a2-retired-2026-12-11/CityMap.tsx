// The real Sentinel-2 study area (~28 x 22 km of Bengaluru) laid on the globe at its true place,
// with the U-Net land-cover map revealed by a scan line (the pushbroom sensor's way of seeing)
// and the 16 OpenStreetMap lake outlines drawn on top.
import { Html, Line, useTexture } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { CityMeta, LakeDetail } from '../lib/api'
import { enuFrame, km, latLonToVec3 } from '../lib/geo'
import { useUploads } from '../lib/uploads'
import { lakeAtUv, lakeFocus, outlinePoints, utmToLocal } from './lakeGeometry'

const classFragment = /* glsl */ `
  uniform sampler2D rgbMap;
  uniform sampler2D classMap;
  uniform float scan;        // 0..1, how far the class layer has been revealed (top to bottom)
  uniform float classAlpha;  // strength of the class colours over the true-colour image
  uniform float fade;        // whole-map opacity (fades in as the camera arrives)
  #include <logdepthbuf_pars_fragment>
  varying vec2 vUv;
  vec3 classColor(float c) {
    if (c < 0.5) return vec3(0.184, 0.502, 0.878);   // water
    if (c < 1.5) return vec3(0.365, 0.733, 0.424);   // vegetation
    if (c < 2.5) return vec3(0.725, 0.651, 0.549);   // built-up
    return vec3(0.851, 0.537, 0.290);                 // dry / bare
  }
  void main() {
    #include <logdepthbuf_fragment>
    vec3 rgb = texture2D(rgbMap, vUv).rgb;
    float code = floor(texture2D(classMap, vUv).r * 255.0 + 0.5);
    float y = 1.0 - vUv.y;
    float revealed = step(y, scan);
    float known = step(code, 3.5);
    vec3 col = mix(rgb, classColor(code), classAlpha * revealed * known);
    float line = (1.0 - smoothstep(0.0, 0.004, abs(y - scan))) * step(scan, 0.999) * step(0.001, scan);
    col += vec3(0.26, 0.83, 0.9) * line * 1.6;
    gl_FragColor = vec4(col, fade);
    #include <colorspace_fragment>
  }
`
const vertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`

/** UTM grid north differs from true north by the meridian convergence (zone 43N, central meridian 75 E). */
function convergence(lat: number, lon: number) {
  return Math.atan(Math.tan(THREE.MathUtils.degToRad(lon - 75)) * Math.sin(THREE.MathUtils.degToRad(lat)))
}

export interface CityFrame {
  center: THREE.Vector3
  quaternion: THREE.Quaternion
  widthKm: number
  heightKm: number
  lat: number
  lon: number
}

export function cityFrame(city: CityMeta): CityFrame {
  const [lon0, lat0, lon1, lat1] = city.bounds_ll
  const lat = (lat0 + lat1) / 2
  const lon = (lon0 + lon1) / 2
  const { quaternion } = enuFrame(lat, lon)
  const twist = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), convergence(lat, lon))
  const [x0, y0, x1, y1] = city.utm_bounds
  return {
    center: latLonToVec3(lat, lon, 1 + km(0.02)),
    quaternion: quaternion.clone().multiply(twist),
    widthKm: (x1 - x0) / 1000,
    heightKm: (y1 - y0) / 1000,
    lat,
    lon,
  }
}

interface Props {
  city: CityMeta
  year: number
  lakes: LakeDetail[]
  selected?: string | null
  /** picking is on once the opening flight is over */
  interactive?: boolean
  onPick?: (lakeId: string) => void
  /** animated externally: 0..1 */
  uniforms: { scan: { value: number }; classAlpha: { value: number }; fade: { value: number } }
}

export function CityMap({ city, year, lakes, selected, interactive = false, onPick, uniforms }: Props) {
  const entry = city.years.find((y) => y.year === year) ?? city.years[city.years.length - 1]
  const [rgb, cls] = useTexture([entry.rgb_url, entry.class_url])
  rgb.colorSpace = THREE.SRGBColorSpace
  rgb.anisotropy = 8
  cls.magFilter = THREE.NearestFilter
  cls.minFilter = THREE.NearestFilter
  cls.generateMipmaps = false

  const frame = useMemo(() => cityFrame(city), [city])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { rgbMap: { value: rgb }, classMap: { value: cls }, ...uniforms },
        vertexShader: vertex,
        fragmentShader: classFragment,
        transparent: true,
      }),
    [rgb, cls, uniforms],
  )
  const outlines = useMemo(
    () => lakes.map((lk) => ({ id: lk.lake_id, rings: outlinePoints(lk, city, km(0.01)) })),
    [lakes, city],
  )
  // People's uploaded outlines: dashed and a different colour, so they never pass for verified lakes.
  const uploads = useUploads().data
  const uploaded = useMemo(
    () =>
      (uploads ?? []).map((u) => ({
        id: u.upload_id,
        rings: u.rings_utm.map((ring) => ring.map(([x, y]) => utmToLocal(city, x, y, km(0.012)))),
      })),
    [uploads, city],
  )
  const labels = useMemo(
    () => new Map(lakes.map((lk) => [lk.lake_id, lakeFocus(lk, city).local.setY(km(0.05))])),
    [lakes, city],
  )
  const [hovered, setHovered] = useState<string | null>(null)

  // Picking: the clicked map point is turned back into UTM and tested against each lake outline,
  // so a click anywhere on the water selects the lake, not only on its thin outline.
  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.uv ? lakeAtUv(e.uv, city, lakes) : null)
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (!interactive) return
    const id = pick(e)?.lake_id ?? null
    if (id !== hovered) {
      setHovered(id)
      document.body.style.cursor = id ? 'pointer' : ''
    }
  }
  const onLeave = () => {
    setHovered(null)
    document.body.style.cursor = ''
  }
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!interactive || e.delta > 4) return // a drag to orbit is not a click
    const lake = pick(e)
    if (lake) onPick?.(lake.lake_id)
  }
  const labelFor = (id: string | null) => {
    const lake = id ? lakes.find((lk) => lk.lake_id === id) : undefined
    const at = id ? labels.get(id) : undefined
    return lake && at ? { lake, at } : null
  }
  const hoverLabel = hovered !== selected ? labelFor(hovered) : null
  const selectedLabel = labelFor(selected ?? null)

  const lineGroup = useRef<THREE.Group>(null)
  useFrame(() => {
    if (lineGroup.current) lineGroup.current.visible = uniforms.fade.value > 0.05
  })

  return (
    <group position={frame.center} quaternion={frame.quaternion}>
      <mesh
        rotation-x={-Math.PI / 2}
        material={material}
        renderOrder={1}
        onPointerMove={onMove}
        onPointerOut={onLeave}
        onClick={onClick}
      >
        <planeGeometry args={[km(frame.widthKm), km(frame.heightKm)]} />
      </mesh>
      <group ref={lineGroup}>
        {outlines.map((o) =>
          o.rings.map((pts, i) => (
            <Line
              key={`${o.id}-${i}`}
              points={pts}
              color={o.id === selected ? '#f4b740' : o.id === hovered ? '#e6eef7' : '#43d3e6'}
              lineWidth={o.id === selected ? 3 : o.id === hovered ? 2.4 : 1.6}
              transparent
              opacity={0.95}
              renderOrder={2}
            />
          )),
        )}
        {uploaded.map((o) =>
          o.rings.map((pts, i) => (
            <Line key={`upload-${o.id}-${i}`} points={pts} color="#e58fd8" lineWidth={1.8} dashed
              dashSize={km(0.04)} gapSize={km(0.03)} transparent opacity={0.95} renderOrder={2} />
          )),
        )}
        {interactive &&
          [selectedLabel, hoverLabel].map(
            (l, i) =>
              l && (
                <Html key={i} position={l.at} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
                  <span className={`maplabel ${i === 0 ? 'maplabel--selected' : ''}`}>{l.lake.name}</span>
                </Html>
              ),
          )}
      </group>
    </group>
  )
}
