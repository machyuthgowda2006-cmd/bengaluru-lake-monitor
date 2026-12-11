// The globe: NASA Blue Marble (February, our season) by day, Black Marble city lights on the
// night side, and a thin atmosphere rim. Textures are self-hosted in public/earth/.
import { useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { latLonToVec3 } from '../lib/geo'

// Sun over the western Indian Ocean: India in late-morning light, East Asia already in night.
export const SUN_DIR = latLonToVec3(-8, 58).normalize()

const earthVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec2 vUv;
  varying vec3 vNormalW;
  void main() {
    vUv = uv;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`

const earthFragment = /* glsl */ `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform vec3 sunDir;
  uniform float closeDim;  // 1 far away, ~0.15 when the camera is near the ground
  #include <logdepthbuf_pars_fragment>
  varying vec2 vUv;
  varying vec3 vNormalW;
  void main() {
    #include <logdepthbuf_fragment>
    float d = dot(normalize(vNormalW), sunDir);
    float dayMix = smoothstep(-0.12, 0.22, d);
    vec3 day = texture2D(dayMap, vUv).rgb;
    day = pow(day, vec3(1.08)) * 0.95;
    float lights = texture2D(nightMap, vUv).r;
    vec3 night = vec3(1.0, 0.78, 0.45) * pow(lights, 1.6) * 1.25 + vec3(0.006, 0.014, 0.03);
    // close to the ground the 5 km/px globe texture is only context: dim it so the 10 m map reads
    gl_FragColor = vec4(mix(night, day, dayMix) * closeDim, 1.0);
    #include <colorspace_fragment>
  }
`

const atmoVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vNormalV;
  varying vec3 vPosV;
  void main() {
    vNormalV = normalize(normalMatrix * normal);
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    vPosV = p.xyz;
    gl_Position = projectionMatrix * p;
    #include <logdepthbuf_vertex>
  }
`

const atmoFragment = /* glsl */ `
  uniform vec3 color;
  #include <logdepthbuf_pars_fragment>
  varying vec3 vNormalV;
  varying vec3 vPosV;
  void main() {
    #include <logdepthbuf_fragment>
    float rim = 1.0 - abs(dot(normalize(vNormalV), normalize(-vPosV)));
    float a = pow(rim, 3.2) * 0.85;
    gl_FragColor = vec4(color, a);
  }
`

export function Earth({ segments = 128 }: { segments?: number }) {
  const [day, night] = useTexture(['/earth/earth_day_feb2004.jpg', '/earth/earth_night_2016.jpg'])
  day.colorSpace = THREE.SRGBColorSpace
  day.anisotropy = 8

  const earthMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          dayMap: { value: day },
          nightMap: { value: night },
          sunDir: { value: SUN_DIR },
          closeDim: { value: 1 },
        },
        vertexShader: earthVertex,
        fragmentShader: earthFragment,
      }),
    [day, night],
  )
  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { color: { value: new THREE.Color('#5fc8ff') } },
        vertexShader: atmoVertex,
        fragmentShader: atmoFragment,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )

  useFrame(({ camera }) => {
    const altitude = camera.position.length() - 1 // scene units, 1 = 6371 km
    earthMat.uniforms.closeDim.value = THREE.MathUtils.lerp(0.14, 1, THREE.MathUtils.smoothstep(altitude, 0.004, 0.12))
  })

  return (
    <group>
      <mesh material={earthMat}>
        <sphereGeometry args={[1, segments, segments / 2]} />
      </mesh>
      <mesh material={atmoMat} scale={1.025}>
        <sphereGeometry args={[1, 96, 48]} />
      </mesh>
    </group>
  )
}
