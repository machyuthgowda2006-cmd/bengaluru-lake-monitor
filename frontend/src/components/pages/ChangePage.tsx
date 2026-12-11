// Compare any two years for one lake: the two images side by side and what changed, class by class.
import { useState } from 'react'
import { useApi, type LakeDetail, type SceneImage, type YearRow } from '../../lib/api'
import { CLASSES } from '../../lib/labels'
import { useSelectedLake } from '../../lib/selection'
import { ClassCanvas, frameStyle } from '../lake/ImageCompare'
import { Expandable } from '../Lightbox'
import { onRadioGroupKeyDown, radioTabIndex } from '../../lib/radioGroup'
import { Loading } from '../Status'

interface Props {
  lakes: LakeDetail[]
  years: number[]
}

function SceneView({ scene, lake, mode, large = false }: { scene?: SceneImage; lake: LakeDetail; mode: 'photo' | 'classes'; large?: boolean }) {
  const [ratio, setRatio] = useState(1)
  if (!scene?.rgb_url) return <p className="panel__note">No usable image this year.</p>
  return (
    <figure className="compare">
      <div className="compare__frame" style={frameStyle(ratio, large)}>
        <img className="compare__layer" src={scene.rgb_url} alt={`True-colour image of ${lake.name}, ${scene.date}`}
          onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || 1)} />
        {mode === 'classes' && scene.class_url && (
          <ClassCanvas src={scene.class_url} label={`Land-cover classes of ${lake.name}, ${scene.date}`} />
        )}
        <svg className="compare__layer" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          {lake.outline_norm.map((ring, i) => (
            <polygon key={i} points={ring.map(([u, v]) => `${u},${v}`).join(' ')} className="compare__outline" />
          ))}
        </svg>
      </div>
      <figcaption className="panel__note data">{scene.date}</figcaption>
    </figure>
  )
}

const fmt = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(1))

export function ChangePage({ lakes, years }: Props) {
  const [selected, setSelected] = useSelectedLake()
  const [a, setA] = useState(years[0])
  const [b, setB] = useState(years.at(-1) ?? years[0])
  const [mode, setMode] = useState<'photo' | 'classes'>('classes')
  const lake = lakes.find((lk) => lk.lake_id === selected) ?? null
  const id = lake?.lake_id
  const history = useApi<YearRow[]>(id ? `/api/lakes/${id}/history?method=unet_v2` : null)
  const images = useApi<SceneImage[]>(id ? `/api/lakes/${id}/images?method=unet_v2` : null)
  const firstClear = (y: number) => images.data?.find((s) => s.year === y && !s.skipped && s.rgb_url)
  const rowA = history.data?.find((r) => r.year === a)
  const rowB = history.data?.find((r) => r.year === b)
  const sorted = [...lakes].sort((x, y) => x.name.localeCompare(y.name))

  const yearSelect = (label: string, value: number, set: (y: number) => void) => (
    <label className="filters__field">
      <span className="eyebrow">{label}</span>
      <select className="select data" value={value} onChange={(e) => set(Number(e.target.value))}>
        {years.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    </label>
  )

  return (
    <section className="panel panel--wide panel--scroll" aria-labelledby="change-h">
      <div className="lakehead">
        <p className="eyebrow">Historical change</p>
        <label className="sr-only" htmlFor="change-lake">Lake</label>
        <select id="change-lake" className="select" value={id ?? ''} onChange={(e) => setSelected(e.target.value || null)}>
          <option value="">Choose a lake…</option>
          {sorted.map((lk) => (
            <option key={lk.lake_id} value={lk.lake_id}>{lk.name}</option>
          ))}
        </select>
      </div>
      <h2 id="change-h">{lake ? `${lake.name}, ${a} → ${b}` : 'Choose a lake'}</h2>
      {!lake && <p className="panel__note">Pick a lake above or on the 3D map, then any two years.</p>}

      {lake && (
        <>
          <div className="filters">
            {yearSelect('From', a, setA)}
            {yearSelect('To', b, setB)}
            <div className="seg" role="radiogroup" aria-label="Image layer" onKeyDown={onRadioGroupKeyDown}>
              {(['photo', 'classes'] as const).map((m) => (
                <button key={m} role="radio" aria-checked={mode === m} tabIndex={radioTabIndex(mode === m)}
                  className={`seg__btn ${mode === m ? 'is-active' : ''}`} onClick={() => setMode(m)}>
                  {m === 'photo' ? 'Photo' : 'Classes'}
                </button>
              ))}
            </div>
          </div>

          {images.loading && <Loading what="images" />}
          <Expandable title={`${lake.name}, ${a} and ${b}`}>
            {(large) => (
              <div className={`pair ${large ? 'pair--large' : ''}`}>
                <SceneView scene={firstClear(a)} lake={lake} mode={mode} large={large} />
                <SceneView scene={firstClear(b)} lake={lake} mode={mode} large={large} />
              </div>
            )}
          </Expandable>

          <div className="tablewrap" tabIndex={0} role="region" aria-label="Land cover change table"><table className="datatable">
            <caption className="sr-only">Land cover inside the outline, {a} and {b}, hectares (U-Net)</caption>
            <thead>
              <tr>
                <th scope="col">Class</th>
                <th scope="col" className="num">{a}</th>
                <th scope="col" className="num">{b}</th>
                <th scope="col" className="num">Change</th>
              </tr>
            </thead>
            <tbody>
              {CLASSES.map(({ key, label, token }) => {
                const va = rowA?.[key] ?? null
                const vb = rowB?.[key] ?? null
                const d = va != null && vb != null ? vb - va : null
                return (
                  <tr key={key}>
                    <th scope="row"><i className="swatch" style={{ background: `var(${token})` }} aria-hidden="true" />{label}</th>
                    <td className="data num">{fmt(va)}</td>
                    <td className="data num">{fmt(vb)}</td>
                    <td className={`data num ${d == null ? '' : d > 0 ? 'is-up' : d < 0 ? 'is-down' : ''}`}>
                      {d == null ? '—' : `${d > 0 ? '+' : ''}${d.toFixed(1)}`}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
          <p className="panel__note">
            Hectares inside the {lake.mapped_ha.toFixed(1)} ha OpenStreetMap outline, U-Net, mean of each year's clear
            scenes ({rowA?.scenes ?? 0} in {a}, {rowB?.scenes ?? 0} in {b}). Images show each year's first clear scene.
          </p>
        </>
      )}
    </section>
  )
}
