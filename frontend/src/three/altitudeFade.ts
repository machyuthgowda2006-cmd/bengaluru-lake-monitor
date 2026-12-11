// How visible a map layer is at a camera altitude (km). Layers appear while the camera descends and
// disappear again once it is too close for them to help. Interpolated in log altitude, like the flight.

export interface Band {
  /** starts to appear below this altitude */
  appear: number
  /** fully visible below this altitude */
  full: number
  /** starts to fade out below this altitude */
  fade: number
  /** gone below this altitude */
  gone: number
}

const smooth = (x: number) => {
  const t = Math.min(Math.max(x, 0), 1)
  return t * t * (3 - 2 * t)
}

export function bandOpacity(altKm: number, b: Band): number {
  const l = Math.log(Math.max(altKm, 1e-3))
  const fadeIn = smooth((Math.log(b.appear) - l) / (Math.log(b.appear) - Math.log(b.full)))
  const fadeOut = smooth((l - Math.log(b.gone)) / (Math.log(b.fade) - Math.log(b.gone)))
  return fadeIn * fadeOut
}

// Storyboard: India and its states while approaching India, Karnataka filled on the way down to it,
// the Bengaluru boundary from the Karnataka view to the city, labels each in their own stretch.
export const BANDS = {
  states: { appear: 14000, full: 7000, fade: 120, gone: 45 },
  karnataka: { appear: 4500, full: 2400, fade: 900, gone: 380 }, // gone once the view is inside the state
  bengaluru: { appear: 900, full: 400, fade: 22, gone: 12 },
  labelIndia: { appear: 12000, full: 7000, fade: 3200, gone: 2000 },
  labelKarnataka: { appear: 3400, full: 2000, fade: 500, gone: 260 },
  labelBengaluru: { appear: 420, full: 260, fade: 130, gone: 75 },
} satisfies Record<string, Band>
