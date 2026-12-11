// The opening flight's camera, shared with the street map so it can take over at Bengaluru without a jump.
// Written every frame by the 3D scene; read every frame by the map during the hand-off. Not React state.
import type { Pose } from '../three/cameraPath'

export const introCamera: { pose: Pose | null; t: number } = { pose: null, t: 0 }
