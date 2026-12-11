// The opening flight (orbit -> India -> Karnataka -> Bengaluru), once per session or again on Replay.
// It publishes its camera every frame (lib/introCamera) so the street map can take over at Bengaluru
// without a jump; after the flight this scene is unmounted and the street map is the map.
import { Stars } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import gsap from 'gsap'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { CityMeta } from '../lib/api'
import { BENGALURU } from '../lib/geo'
import { introCamera } from '../lib/introCamera'
import { MAP_FOV } from '../lib/mapView'
import { CITY_TILT, fitDistanceKm, introPoses, poseToCamera, samplePath } from './cameraPath'
import { Boundaries } from './Boundaries'
import { Earth, SUN_DIR } from './Earth'
import { Satellite } from './Satellite'

export type Stage = 'intro' | 'explore'

interface Props {
  reducedMotion: boolean
  city: CityMeta | null
  onIntroDone: () => void
  onProgress?: (t: number) => void
}

const INTRO_SECONDS = 16

function Rig({ reducedMotion, city, onIntroDone, onProgress }: Props) {
  const { camera, size } = useThree()
  const progress = useRef({ t: 0 })
  const target = useMemo(() => {
    if (!city) return { ...BENGALURU, widthKm: 28, heightKm: 22 }
    const [lon0, lat0, lon1, lat1] = city.bounds_ll
    const [x0, y0, x1, y1] = city.utm_bounds
    return { lat: (lat0 + lat1) / 2, lon: (lon0 + lon1) / 2, widthKm: (x1 - x0) / 1000, heightKm: (y1 - y0) / 1000 }
  }, [city])
  const cityKm = fitDistanceKm(target.widthKm, target.heightKm, size.width / Math.max(size.height, 1), MAP_FOV, CITY_TILT)
  const poses = useMemo(() => introPoses(target, cityKm), [target, cityKm])

  // Reduced motion: no flight at all.
  useEffect(() => {
    const p = progress.current
    p.t = 0
    if (reducedMotion) {
      onIntroDone()
      return
    }
    const tl = gsap.timeline({ onComplete: onIntroDone })
    tl.to(p, { t: 1, duration: INTRO_SECONDS, ease: 'power1.inOut', onUpdate: () => onProgress?.(p.t) })
    return () => {
      tl.kill()
    }
  }, [reducedMotion])

  useEffect(() => () => void (introCamera.pose = null), [])

  const tmpUp = useRef(new THREE.Vector3())
  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera
    const pose = samplePath(poses, progress.current.t)
    introCamera.pose = pose
    introCamera.t = progress.current.t
    const { position, target: look, up } = poseToCamera(pose)
    camera.position.copy(position)
    camera.up.copy(tmpUp.current.copy(up))
    camera.lookAt(look)
    cam.near = Math.max(position.distanceTo(look) * 0.02, 1e-6)
    cam.far = 60
    cam.updateProjectionMatrix()
  })
  return null
}

export function Experience(props: Props) {
  const lite = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 8) < 4
  return (
    <Canvas
      className="experience"
      dpr={[1, 2]}
      gl={{ antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' }}
      camera={{ fov: MAP_FOV, near: 0.001, far: 60, position: [0, 0, 5] }}
      aria-hidden="true"
    >
      <color attach="background" args={['#050b16']} />
      <ambientLight intensity={0.25} />
      <directionalLight position={SUN_DIR.clone().multiplyScalar(10)} intensity={2.2} />
      <Stars radius={30} depth={20} count={lite ? 1500 : 5000} factor={1.6} saturation={0} fade speed={0.2} />
      {/* The flight (Rig) mounts with the globe, so it never starts over an unloaded Earth. */}
      <Suspense fallback={null}>
        <Earth segments={lite ? 96 : 160} />
        <Boundaries />
        <Rig {...props} />
      </Suspense>
      <Satellite />
    </Canvas>
  )
}
