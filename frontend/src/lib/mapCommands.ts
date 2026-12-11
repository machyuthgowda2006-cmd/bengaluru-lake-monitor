// Buttons in the page panels steer the 3D camera through this channel, so every map action that
// needs a mouse (zoom, reset) also has a keyboard-reachable control.
export type MapCommand = 'zoomIn' | 'zoomOut' | 'reset'

export const mapCommands = new EventTarget()

export function sendMapCommand(cmd: MapCommand) {
  mapCommands.dispatchEvent(new CustomEvent<MapCommand>('command', { detail: cmd }))
}
