// Ground truth: a person traces open water on one lake image (true colour only; the models' results are
// hidden so they cannot sway the tracing). Rules and U-Net are then scored against all traces.
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getJSON, useApi, type LakeDetail, type SceneImage } from '../../lib/api'
import { hasRole, send, useAuth } from '../../lib/auth'
import { onRadioGroupKeyDown, radioTabIndex } from '../../lib/radioGroup'
import { useSelectedLake } from '../../lib/selection'
import { decodeRuns, encodeRuns, fillPolygon, paintLine } from '../../lib/traceMask'
import { Loading } from '../Status'

type Tool = 'paint' | 'erase' | 'shape'
const TOOLS: { value: Tool; label: string }[] = [
  { value: 'paint', label: 'Paint water' },
  { value: 'erase', label: 'Erase' },
  { value: 'shape', label: 'Fill a shape' },
]
const BRUSHES = [
  { value: 0.5, label: '1 px (10 m)' },
  { value: 1.5, label: '3 px' },
  { value: 3.5, label: '7 px' },
]

interface Scores { tp: number; fp: number; fn: number; iou: number | null; precision: number | null; recall: number | null; f1: number | null }
interface Accuracy {
  traces: number
  pixels: number
  methods: Partial<Record<'unet_v2' | 'rules_v1', Scores>>
  per_trace: ({ lake_id: string; date: string; traced_by: string; pixels: number } & Record<'unet_v2' | 'rules_v1', Scores>)[]
  note: string
}
interface TraceRow { lake_id: string; date: string; water_px: number; traced_by: string; traced_at: string }

const pct = (v: number | null | undefined) => (v == null ? '–' : `${(v * 100).toFixed(1)}%`)

export function TracePage({ lakes }: { lakes: LakeDetail[] }) {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const canTrace = hasRole(user, 'analyst')
  const [selected, setSelected] = useSelectedLake()
  const sorted = [...lakes].sort((a, b) => a.name.localeCompare(b.name))
  const lake = lakes.find((lk) => lk.lake_id === selected) ?? sorted[0]
  const images = useApi<SceneImage[]>(lake ? `/api/lakes/${lake.lake_id}/images?method=unet_v2` : null)
  const usable = (images.data ?? []).filter((i) => i.rgb_url && i.class_url)
  const [date, setDate] = useState<string | null>(null)
  const image = usable.find((i) => i.date === date) ?? usable[0]
  const [version, setVersion] = useState(0)
  const traces = useApi<TraceRow[]>(`/api/traces?v=${version}`, true)
  const acc = useApi<Accuracy>(`/api/accuracy?v=${version}`, true)
  const tracedHere = new Set((traces.data ?? []).filter((t) => t.lake_id === lake?.lake_id).map((t) => t.date))

  return (
    <section className="panel panel--wide panel--scroll" aria-labelledby="trace-h">
      <p className="eyebrow">Ground truth</p>
      <h2 id="trace-h">Trace open water, then score the models</h2>
      <p className="panel__note">
        Paint the open water you can see on a true-colour image. The models&apos; answers stay hidden while you
        trace. Each saved trace becomes ground truth for the accuracy table below. Aim for 10–15 images across
        different lakes, years and seasons of water level.
      </p>

      {lake && (
        <div className="filters">
          <label className="filters__field">
            <span className="eyebrow">Lake</span>
            <select className="select" value={lake.lake_id} onChange={(e) => { setSelected(e.target.value); setDate(null) }}>
              {sorted.map((lk) => <option key={lk.lake_id} value={lk.lake_id}>{lk.name}</option>)}
            </select>
          </label>
          <label className="filters__field">
            <span className="eyebrow">Scene</span>
            <select className="select" value={image?.date ?? ''} onChange={(e) => setDate(e.target.value)} disabled={!usable.length}>
              {usable.map((i) => (
                <option key={i.date} value={i.date}>
                  {i.date}{i.cloud_pct ? ` · ${i.cloud_pct}% cloud` : ''}{tracedHere.has(i.date) ? ' · traced' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {images.loading && <Loading what="scene images" />}

      {lake && image?.rgb_url && (
        <Tracer key={`${lake.lake_id}-${image.date}`} lake={lake} date={image.date} rgbUrl={image.rgb_url}
          saved={tracedHere.has(image.date)} canTrace={canTrace} onSaved={() => setVersion((n) => n + 1)} />
      )}
      {!canTrace && (
        <p className="panel__note">
          {user ? 'Analysts and admins can save traces.' : <><Link to="/signin" state={{ from: pathname }}>Sign in</Link> as an analyst to save traces.</>}
        </p>
      )}

      <h3 className="subhead">Accuracy against your traces (open water)</h3>
      {!acc.data && acc.loading && <Loading what="accuracy" />}
      {acc.data && (acc.data.traces === 0 ? (
        <p className="panel__note">No traces yet, so there are no accuracy figures. Trace at least 10 images to get them.</p>
      ) : (
        <>
          <div className="tablewrap" tabIndex={0} role="region" aria-label="Accuracy table">
            <table className="datatable">
              <caption className="sr-only">Water accuracy of each method against hand traces</caption>
              <thead>
                <tr><th scope="col">Method</th><th scope="col">IoU</th><th scope="col">Precision</th><th scope="col">Recall</th><th scope="col">F1</th></tr>
              </thead>
              <tbody>
                {(['unet_v2', 'rules_v1'] as const).map((m) => {
                  const s = acc.data!.methods[m]
                  return (
                    <tr key={m}>
                      <th scope="row">{m === 'unet_v2' ? 'U-Net (v2)' : 'Rules (v1 logic, same scene)'}</th>
                      <td className="data">{pct(s?.iou)}</td><td className="data">{pct(s?.precision)}</td>
                      <td className="data">{pct(s?.recall)}</td><td className="data">{pct(s?.f1)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="panel__note">
            From {acc.data.traces} traced image{acc.data.traces === 1 ? '' : 's'} ({acc.data.pixels.toLocaleString('en-IN')} pixels of 10 m, cloud
            excluded). {acc.data.traces < 10 && 'Fewer than 10 traces: treat these figures as early. '}{acc.data.note}
          </p>
          <ul className="auditlist" aria-label="Traced images">
            {acc.data.per_trace.map((t) => (
              <li key={`${t.lake_id}-${t.date}`}>
                <strong>{lakes.find((lk) => lk.lake_id === t.lake_id)?.name ?? t.lake_id}</strong> <span className="data">{t.date}</span>
                <span className="panel__note"> · by {t.traced_by} · U-Net IoU {pct(t.unet_v2.iou)} · rules IoU {pct(t.rules_v1.iou)}</span>
              </li>
            ))}
          </ul>
        </>
      ))}
    </section>
  )
}

function Tracer({ lake, date, rgbUrl, saved, canTrace, onSaved }: {
  lake: LakeDetail; date: string; rgbUrl: string; saved: boolean; canTrace: boolean; onSaved: () => void
}) {
  const { width: w, height: h } = lake.window
  const mask = useRef<Uint8Array>(new Uint8Array(w * h))
  const canvas = useRef<HTMLCanvasElement>(null)
  const undo = useRef<Uint8Array[]>([])
  const last = useRef<[number, number] | null>(null)
  const [tool, setTool] = useState<Tool>('paint')
  const [brush, setBrush] = useState(1.5)
  const [shape, setShape] = useState<[number, number][]>([])
  const [waterPx, setWaterPx] = useState(0)
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [existing, setExisting] = useState<string | null>(null)

  const draw = useCallback(() => {
    const c = canvas.current?.getContext('2d')
    if (!c) return
    const img = c.createImageData(w, h)
    let n = 0
    mask.current.forEach((v, i) => {
      if (!v) return
      n++
      img.data.set([47, 128, 224, 150], i * 4)
    })
    c.putImageData(img, 0, 0)
    setWaterPx(n)
  }, [w, h])

  // Load the saved trace only when the list says there is one: asking for a missing one is a 404.
  useEffect(() => {
    if (!saved) return
    let live = true
    getJSON<TraceRow & { runs: number[] }>(`/api/traces/${lake.lake_id}/${date}`)
      .then((t) => {
        if (!live) return
        mask.current = decodeRuns(t.runs, w * h)
        setExisting(`Saved by ${t.traced_by} on ${t.traced_at.slice(0, 10)}. You can edit and save again.`)
        draw()
      })
      .catch((e: Error) => live && setStatus({ kind: 'error', text: `The saved trace could not be loaded: ${e.message}` }))
    return () => { live = false }
  }, [saved, lake.lake_id, date, w, h, draw])

  const at = (e: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h]
  }
  const remember = () => {
    undo.current.push(mask.current.slice())
    if (undo.current.length > 30) undo.current.shift()
  }
  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!canTrace) return
    setStatus(null)
    const p = at(e)
    if (tool === 'shape') return setShape((s) => [...s, p])
    e.currentTarget.setPointerCapture(e.pointerId)
    remember()
    last.current = p
    paintLine(mask.current, w, h, p, p, brush, tool === 'paint' ? 1 : 0)
    draw()
  }
  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return
    const p = at(e)
    paintLine(mask.current, w, h, last.current, p, brush, tool === 'paint' ? 1 : 0)
    last.current = p
    draw()
  }
  const onUp = () => { last.current = null }
  const closeShape = () => {
    remember()
    fillPolygon(mask.current, w, h, shape, 1)
    setShape([])
    draw()
  }
  const doUndo = () => {
    const prev = undo.current.pop()
    if (prev) { mask.current = prev; draw() }
  }
  const clear = () => { remember(); mask.current = new Uint8Array(w * h); draw() }
  const save = async () => {
    setBusy(true)
    setStatus(null)
    try {
      await send('POST', '/api/traces', { lake_id: lake.lake_id, date, width: w, height: h, runs: encodeRuns(mask.current) })
      setStatus({ kind: 'ok', text: `Saved: ${lake.name}, ${date}, ${waterPx.toLocaleString('en-IN')} water pixels.` })
      onSaved()
    } catch (err) {
      setStatus({ kind: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tracer">
      {canTrace && (
        <div className="tracer__tools">
          <div className="seg" role="radiogroup" aria-label="Tool" onKeyDown={onRadioGroupKeyDown}>
            {TOOLS.map((t) => (
              <button key={t.value} type="button" role="radio" aria-checked={tool === t.value} tabIndex={radioTabIndex(tool === t.value)}
                className={`seg__btn ${tool === t.value ? 'is-active' : ''}`} onClick={() => { setTool(t.value); setShape([]) }}>
                {t.label}
              </button>
            ))}
          </div>
          {tool !== 'shape' ? (
            <label className="filters__field">
              <span className="eyebrow">Brush</span>
              <select className="select" value={brush} onChange={(e) => setBrush(Number(e.target.value))}>
                {BRUSHES.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </label>
          ) : (
            <button className="btn" type="button" disabled={shape.length < 3} onClick={closeShape}>
              Fill shape ({shape.length} point{shape.length === 1 ? '' : 's'})
            </button>
          )}
          <button className="btn" type="button" onClick={doUndo}>Undo</button>
          <button className="btn" type="button" onClick={clear}>Clear</button>
        </div>
      )}
      <div className="tracer__stage" style={{ aspectRatio: `${w} / ${h}` }}>
        <img src={rgbUrl} alt={`${lake.name}, ${date}, true colour`} draggable={false} />
        <canvas ref={canvas} width={w} height={h} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
          onPointerCancel={onUp} className={canTrace ? 'is-live' : ''}
          aria-label={canTrace ? `Tracing area, ${w} by ${h} pixels of 10 m. Draw with a mouse, pen or finger.` : 'Saved trace'} role="img" />
        <svg className="tracer__shape" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
          {shape.length > 0 && <polyline points={shape.map((p) => p.join(',')).join(' ')} vectorEffect="non-scaling-stroke" />}
        </svg>
      </div>
      <p className="panel__note">
        {waterPx.toLocaleString('en-IN')} water pixels = {(waterPx * 0.01).toFixed(2)} ha. Freehand tracing needs a
        pointer (mouse, pen or touch); it has no keyboard equivalent. {existing}
      </p>
      {status && <p className={status.kind === 'ok' ? 'form__ok' : 'form__error'} role={status.kind === 'ok' ? 'status' : 'alert'}>{status.text}</p>}
      {canTrace && (
        <button className="btn btn--primary" type="button" onClick={save} disabled={busy} aria-busy={busy}>
          {busy ? 'Saving…' : 'Save trace'}
        </button>
      )}
    </div>
  )
}
