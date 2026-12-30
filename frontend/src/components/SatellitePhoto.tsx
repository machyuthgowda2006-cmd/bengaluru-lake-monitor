// The login page's satellite picture: a card that floats slowly and leans towards the pointer (CSS in login.css;
// still with reduced motion). The picture came with the owner's design and its source is not known, so it is
// labelled an illustration, not a photograph of a named satellite.
import { useRef, type PointerEvent } from 'react'

export function SatellitePhoto() {
  const ref = useRef<HTMLDivElement>(null)
  const lean = (rx: number, ry: number, gx: number, gy: number) => {
    const s = ref.current?.style
    s?.setProperty('--rx', `${rx.toFixed(2)}deg`)
    s?.setProperty('--ry', `${ry.toFixed(2)}deg`)
    s?.setProperty('--gx', `${gx.toFixed(1)}%`)
    s?.setProperty('--gy', `${gy.toFixed(1)}%`)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width
    const y = (e.clientY - r.top) / r.height
    lean((0.5 - y) * 7.5, (x - 0.5) * 9, x * 100, y * 100)
  }
  return (
    <div ref={ref} className="satcard" onPointerMove={onMove} onPointerLeave={() => lean(0, 0, 52, 26)}>
      <div className="satcard__rig">
        <div className="satcard__float">
          <div className="satcard__back" aria-hidden="true" />
          <figure className="satcard__shell">
            <div className="satcard__clip">
              <img src="/login/satellite.webp" width={1200} height={896} draggable={false}
                alt="An Earth observation satellite with gold foil and two solar panels, above a turquoise coast and clouds" />
              <div className="satcard__scrim" aria-hidden="true" />
              <div className="satcard__sweep" aria-hidden="true" />
              <div className="satcard__glint" aria-hidden="true" />
            </div>
            <div className="satcard__rim" aria-hidden="true" />
            <figcaption><span>Earth observation satellite</span><small>Illustration</small></figcaption>
          </figure>
        </div>
      </div>
    </div>
  )
}
