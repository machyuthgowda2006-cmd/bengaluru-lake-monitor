// India, its states and union territories, a Karnataka highlight and the Bengaluru city boundary on the globe,
// from public/map/boundaries.json (Natural Earth + OpenStreetMap, built by pipeline/build_boundaries.py).
// Lines have a constant on-screen width, so they stay sharp at every altitude; each layer fades in and out
// with the camera's altitude (altitudeFade.ts), so the opening flight reads India → Karnataka → Bengaluru.
import { Html, Line } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { Line2, LineSegments2 } from 'three-stdlib'
import { EARTH_RADIUS_KM, latLonToVec3 } from '../lib/geo'
import { BANDS, bandOpacity, type Band } from './altitudeFade'

type Ring = [number, number][] // [lon, lat]
interface BoundaryData {
  india: Ring[]
  states: { name: string; rings: Ring[] }[]
  karnataka: Ring[]
  bengaluru: Ring[]
  labels: Record<'India' | 'Karnataka' | 'Bengaluru', [number, number]>
}

const LINE_LIFT_KM = 1.5
const FILL_LIFT_KM = 8 // above the sag of the fill's long flat triangles (~5 km over Karnataka)
const at = (lon: number, lat: number, liftKm: number) => latLonToVec3(lat, lon, 1 + liftKm / EARTH_RADIUS_KM)

/** Ring outlines as segment pairs (one draw call per layer). */
function segments(rings: Ring[], liftKm: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = []
  for (const ring of rings)
    for (let i = 1; i < ring.length; i++) out.push(at(...ring[i - 1], liftKm), at(...ring[i], liftKm))
  return out
}

function fillGeometry(rings: Ring[], liftKm: number) {
  const pos: number[] = []
  for (const ring of rings) {
    const contour = ring.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y))
    for (const tri of THREE.ShapeUtils.triangulateShape(contour, []))
      for (const k of tri) pos.push(...at(contour[k].x, contour[k].y, liftKm).toArray())
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  return g
}

export function Boundaries() {
  const [data, setData] = useState<BoundaryData | null>(null)
  useEffect(() => {
    let live = true
    fetch('/map/boundaries.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d: BoundaryData) => live && setData(d))
      .catch((e) => console.warn('Boundaries not loaded:', e)) // the flight still works without them
    return () => {
      live = false
    }
  }, [])
  return data ? <BoundaryLayers data={data} /> : null
}

function BoundaryLayers({ data }: { data: BoundaryData }) {
  const geo = useMemo(
    () => ({
      states: segments(data.states.flatMap((s) => s.rings), LINE_LIFT_KM),
      india: segments(data.india, LINE_LIFT_KM),
      karnataka: segments(data.karnataka, LINE_LIFT_KM),
      bengaluru: segments(data.bengaluru, LINE_LIFT_KM * 0.2),
      fill: fillGeometry(data.karnataka, FILL_LIFT_KM),
      label: (name: keyof BoundaryData['labels'], liftKm: number) => at(...data.labels[name], liftKm),
    }),
    [data],
  )
  useEffect(() => () => geo.fill.dispose(), [geo])

  const lines = useRef<Partial<Record<'states' | 'india' | 'karnataka' | 'bengaluru', Line2 | LineSegments2 | null>>>({})
  const fill = useRef<THREE.Mesh>(null)
  const labels = useRef<Partial<Record<'India' | 'Karnataka' | 'Bengaluru', HTMLSpanElement | null>>>({})
  const LINE_BAND: Record<string, { band: Band; max: number }> = {
    states: { band: BANDS.states, max: 0.55 },
    india: { band: BANDS.states, max: 0.95 },
    karnataka: { band: BANDS.karnataka, max: 1 },
    bengaluru: { band: BANDS.bengaluru, max: 0.95 },
  }
  const LABEL_BAND = { India: BANDS.labelIndia, Karnataka: BANDS.labelKarnataka, Bengaluru: BANDS.labelBengaluru }

  useFrame(({ camera }) => {
    const alt = (camera.position.length() - 1) * EARTH_RADIUS_KM
    for (const [k, { band, max }] of Object.entries(LINE_BAND)) {
      const line = lines.current[k as keyof typeof lines.current]
      if (!line) continue
      const o = bandOpacity(alt, band) * max
      line.material.opacity = o
      line.visible = o > 0.01
    }
    if (fill.current) {
      const o = bandOpacity(alt, BANDS.karnataka) * 0.42
      ;(fill.current.material as THREE.MeshBasicMaterial).opacity = o
      fill.current.visible = o > 0.01
    }
    for (const [k, band] of Object.entries(LABEL_BAND)) {
      const el = labels.current[k as keyof typeof labels.current]
      if (el) el.style.opacity = String(bandOpacity(alt, band))
    }
  })

  const line = (key: keyof typeof LINE_BAND, points: THREE.Vector3[], color: string, width: number) => (
    <Line
      ref={(l) => {
        lines.current[key as keyof typeof lines.current] = l
      }}
      points={points}
      segments
      color={color}
      lineWidth={width}
      transparent
      opacity={0}
      depthWrite={false}
      renderOrder={3}
    />
  )

  return (
    <group>
      <mesh ref={fill} geometry={geo.fill} renderOrder={2} visible={false}>
        <meshBasicMaterial color="#e63946" transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {line('states', geo.states, '#d6e6ff', 1)}
      {line('india', geo.india, '#ffffff', 1.8)}
      {line('karnataka', geo.karnataka, '#ff8a80', 2.2)}
      {line('bengaluru', geo.bengaluru, '#ffffff', 2)}
      {(['India', 'Karnataka', 'Bengaluru'] as const).map((name) => (
        <Html key={name} position={geo.label(name, 3)} center zIndexRange={[3, 0]} style={{ pointerEvents: 'none' }}>
          <span
            className={`geolabel geolabel--${name.toLowerCase()}`}
            style={{ opacity: 0 }}
            ref={(el) => {
              labels.current[name] = el
            }}
          >
            {name}
          </span>
        </Html>
      ))}
    </group>
  )
}
