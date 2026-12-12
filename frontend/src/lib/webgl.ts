/** True when this browser can draw WebGL (the 3D intro, the street map and the picture sphere need it). */
export function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}
