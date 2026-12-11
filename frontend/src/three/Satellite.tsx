// A simple low-poly Sentinel-2 built in code (no downloaded model): body, single solar wing,
// the MultiSpectral Instrument on the Earth-facing side. Flies a near-polar orbit at 786 km.
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { km } from '../lib/geo'

const ORBIT_R = 1 + km(786)
const INCLINATION = THREE.MathUtils.degToRad(98.6)

export function Satellite({ speed = 0.06, phase = 0.6, scale = 0.018 }) {
  const group = useRef<THREE.Group>(null)
  const plane = useRef(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), INCLINATION - Math.PI / 2))
  const swath = useRef<THREE.Mesh>(null)

  useFrame(({ clock }) => {
    const a = phase + clock.getElapsedTime() * speed
    const pos = new THREE.Vector3(Math.cos(a) * ORBIT_R, 0, Math.sin(a) * ORBIT_R).applyQuaternion(plane.current)
    const vel = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).applyQuaternion(plane.current)
    const g = group.current
    if (!g) return
    g.position.copy(pos)
    // nadir-pointing: local -Y faces the Earth, local Z along track
    const m = new THREE.Matrix4().lookAt(pos, pos.clone().add(vel), pos.clone().normalize())
    g.quaternion.setFromRotationMatrix(m)
    if (swath.current) (swath.current.material as THREE.MeshBasicMaterial).opacity = 0.12 + 0.05 * Math.sin(a * 40)
  })

  return (
    <group ref={group}>
      <group scale={scale}>
        <mesh>
          <boxGeometry args={[1.1, 1.3, 1.6]} />
          <meshStandardMaterial color="#c9ccd2" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.8, 0.2]}>
          <boxGeometry args={[0.7, 0.35, 0.6]} />
          <meshStandardMaterial color="#2a2f36" metalness={0.4} roughness={0.6} />
        </mesh>
        <mesh position={[2.6, 0.2, 0]}>
          <boxGeometry args={[3.6, 0.05, 1.3]} />
          <meshStandardMaterial color="#1b3a6b" metalness={0.8} roughness={0.25} emissive="#0b2346" />
        </mesh>
        <mesh position={[0.75, 0.2, 0]}>
          <boxGeometry args={[0.5, 0.08, 0.08]} />
          <meshStandardMaterial color="#9aa0a8" />
        </mesh>
      </group>
      {/* the 290 km imaging swath, drawn as a faint beam to the ground */}
      <mesh ref={swath} position={[0, -km(786) / 2, 0]}>
        <coneGeometry args={[km(145), km(786), 4, 1, true]} />
        <meshBasicMaterial color="#43d3e6" transparent opacity={0.14} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}
