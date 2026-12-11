// True-colour image with the land-cover classes revealed by a slider (left: what the satellite saw,
// right: what the model labelled), plus the OpenStreetMap outline. Class PNGs hold raw codes
// (0 water, 1 vegetation, 2 built-up, 3 dry, 254 cloud, 255 no data), coloured here from the CSS tokens.
import { useEffect, useRef, useState } from 'react'

const TOKENS = ['--water', '--vegetation', '--built', '--dry'] as const

function tokenRgb(name: string): [number, number, number] {
  const probe = document.createElement('i')
  probe.style.color = `var(${name})`
  document.body.appendChild(probe)
  const m = getComputedStyle(probe).color.match(/\d+/g) ?? ['0', '0', '0']
  probe.remove()
  return [Number(m[0]), Number(m[1]), Number(m[2])]
}

export function ClassCanvas({ src, label }: { src: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    const img = new Image()
    img.onload = () => {
      const c = ref.current
      if (!c) return
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const ctx = c.getContext('2d', { willReadFrequently: true })
      if (!ctx) return
      ctx.drawImage(img, 0, 0)
      const data = ctx.getImageData(0, 0, c.width, c.height)
      const palette = TOKENS.map(tokenRgb)
      const px = data.data
      for (let i = 0; i < px.length; i += 4) {
        const code = px[i]
        if (code <= 3) {
          ;[px[i], px[i + 1], px[i + 2]] = palette[code]
          px[i + 3] = 255
        } else if (code === 254) {
          px[i] = px[i + 1] = px[i + 2] = 200 // cloud: light grey
          px[i + 3] = 255
        } else px[i + 3] = 0 // no data: show the photo underneath
      }
      ctx.putImageData(data, 0, 0)
      setError(false)
    }
    img.onerror = () => setError(true)
    img.src = src
  }, [src])
  return (
    <>
      <canvas ref={ref} className="compare__layer compare__classes" role="img" aria-label={label} />
      {error && <p className="compare__error">Class image could not be loaded.</p>}
    </>
  )
}

interface Props {
  rgbUrl: string
  classUrl: string | null
  outline: number[][][]
  caption: string
  large?: boolean
}

/** Frame width that keeps the image's shape and caps its height (inline 22rem, in the dialog the viewport). */
export function frameStyle(ratio: number, large = false) {
  const maxH = large ? '(100dvh - 11rem)' : '22rem'
  return { aspectRatio: ratio, width: `min(100%, calc(${maxH} * ${ratio}))` }
}

export function ImageCompare({ rgbUrl, classUrl, outline, caption, large = false }: Props) {
  const [split, setSplit] = useState(50)
  const [ratio, setRatio] = useState(1)
  return (
    <figure className="compare">
      <div className="compare__frame" style={frameStyle(ratio, large)}>
        <img
          className="compare__layer"
          src={rgbUrl}
          alt={`True-colour Sentinel-2 image: ${caption}`}
          onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || 1)}
        />
        {classUrl && (
          <div className="compare__clip" style={{ clipPath: `inset(0 0 0 ${split}%)` }}>
            <ClassCanvas src={classUrl} label={`Land-cover classes: ${caption}`} />
          </div>
        )}
        <svg className="compare__layer" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          {outline.map((ring, i) => (
            <polygon key={i} points={ring.map(([u, v]) => `${u},${v}`).join(' ')} className="compare__outline" />
          ))}
        </svg>
        {classUrl && <span className="compare__divider" style={{ left: `${split}%` }} aria-hidden="true" />}
      </div>
      {classUrl && (
        <label className="compare__slider">
          <span className="eyebrow">Photo</span>
          <input
            type="range"
            min={0}
            max={100}
            value={split}
            onChange={(e) => setSplit(Number(e.target.value))}
            aria-label="Move the divide between the photo and the land-cover classes"
          />
          <span className="eyebrow">Classes</span>
        </label>
      )}
      <figcaption className="panel__note data">{caption}</figcaption>
    </figure>
  )
}
