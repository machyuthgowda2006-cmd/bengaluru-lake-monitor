// Lake explorer: one lake's imagery, land-cover history and alerts, for either method.
import { useEffect, useState } from 'react'
import { useApi, type Alert, type LakeDetail, type Method, type SceneImage, type YearRow } from '../../lib/api'
import { useSelectedLake } from '../../lib/selection'
import { onRadioGroupKeyDown, radioTabIndex } from '../../lib/radioGroup'
import { Expandable } from '../Lightbox'
import { Loading } from '../Status'
import { HistoryChart } from './HistoryChart'
import { ImageCompare } from './ImageCompare'
import { LakeAlerts } from './LakeAlerts'

interface Props {
  lakes: LakeDetail[]
  years: number[]
  year: number
  onYear: (y: number) => void
}

const METHODS: { id: Method; label: string }[] = [
  { id: 'unet_v2', label: 'U-Net (v2)' },
  { id: 'rules_v1', label: 'Rules (v1)' },
]

export function LakePage({ lakes, years, year, onYear }: Props) {
  const [selected, setSelected] = useSelectedLake()
  const [method, setMethod] = useState<Method>('unet_v2')
  const lake = lakes.find((lk) => lk.lake_id === selected) ?? null
  const m: Method = lake?.has_v1 ? method : 'unet_v2'

  const id = lake?.lake_id
  const history = useApi<YearRow[]>(id ? `/api/lakes/${id}/history?method=${m}` : null)
  const images = useApi<SceneImage[]>(id ? `/api/lakes/${id}/images?method=${m}` : null)
  const alerts = useApi<Alert[]>(id ? `/api/alerts?lake_id=${id}` : null)

  const scenes = (images.data ?? []).filter((s) => s.year === year && !s.skipped && s.rgb_url)
  const [date, setDate] = useState<string | null>(null)
  useEffect(() => setDate(null), [id, year, m])
  const scene = scenes.find((s) => s.date === date) ?? scenes[0]
  const row = history.data?.find((r) => r.year === year)
  const sorted = [...lakes].sort((a, b) => a.name.localeCompare(b.name))

  return (
    <section className="panel panel--wide panel--scroll" aria-labelledby="lake-h">
      <div className="lakehead">
        <p className="eyebrow">Lake explorer</p>
        <label className="sr-only" htmlFor="lake-pick">
          Lake
        </label>
        <select
          id="lake-pick"
          className="select"
          value={lake?.lake_id ?? ''}
          onChange={(e) => setSelected(e.target.value || null)}
        >
          <option value="">Choose a lake…</option>
          {sorted.map((lk) => (
            <option key={lk.lake_id} value={lk.lake_id}>
              {lk.name}
            </option>
          ))}
        </select>
      </div>

      {!lake ? (
        <>
          <h2 id="lake-h">Choose a lake</h2>
          <p className="panel__note">Pick one from the list above, or click a lake on the 3D map.</p>
        </>
      ) : (
        <>
          <h2 id="lake-h">{lake.name}</h2>

          <div className="seg" role="radiogroup" aria-label="Method" onKeyDown={onRadioGroupKeyDown}>
            {METHODS.map((opt) => {
              const disabled = opt.id === 'rules_v1' && !lake.has_v1
              return (
                <button
                  key={opt.id}
                  role="radio"
                  aria-checked={m === opt.id}
                  tabIndex={radioTabIndex(m === opt.id)}
                  disabled={disabled}
                  title={disabled ? 'The v1 rules run has no results for this lake' : undefined}
                  className={`seg__btn ${m === opt.id ? 'is-active' : ''}`}
                  onClick={() => setMethod(opt.id)}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>

          {!lake.has_v1 && <p className="panel__note">The v1 rules run has no results for this lake, so only U-Net is available.</p>}

          <dl className="stats">
            <div>
              <dt>Mapped area</dt>
              <dd className="data">
                {lake.mapped_ha.toFixed(0)}
                <small> ha</small>
              </dd>
            </div>
            <div>
              <dt>Open water {year}</dt>
              <dd className="data">
                {row?.water_ha != null ? row.water_ha.toFixed(1) : '—'}
                <small> ha</small>
              </dd>
            </div>
            <div>
              <dt>Clear scenes {year}</dt>
              <dd className="data">{row?.scenes ?? 0}</dd>
            </div>
          </dl>
          {!row && history.data && <p className="panel__note">No clear scene for this lake in {year}.</p>}

          <h3 className="subhead">Imagery, {year}</h3>
          {images.error && <p className="panel__note">Images not available: {images.error}</p>}
          {scenes.length > 1 && (
            <div className="chips" role="radiogroup" aria-label="Scene date" onKeyDown={onRadioGroupKeyDown}>
              {scenes.map((s) => (
                <button
                  key={s.date}
                  role="radio"
                  aria-checked={s === scene}
                  tabIndex={radioTabIndex(s === scene)}
                  className={`chip chip--btn data ${s === scene ? 'is-active' : ''}`}
                  onClick={() => setDate(s.date)}
                >
                  {s.date}
                </button>
              ))}
            </div>
          )}
          {images.loading && <Loading what="images" />}
          {scene?.rgb_url ? (
            <Expandable title={`${lake.name}, ${scene.date}: photo and land-cover classes`}>
              {(large) => (
                <ImageCompare
                  key={scene.rgb_url}
                  large={large}
                  rgbUrl={scene.rgb_url as string}
                  classUrl={scene.class_url}
                  outline={lake.outline_norm}
                  caption={`${lake.name}, ${scene.date} · ${scene.scene_id} · cloud ${scene.cloud_pct ?? 'n/a'}%`}
                />
              )}
            </Expandable>
          ) : (
            images.data && <p className="panel__note">No usable image for {year}.</p>
          )}

          <h3 className="subhead">Land cover, {years[0]}–{years.at(-1)}</h3>
          {history.loading && <Loading what="history" />}
          {history.data && (
            <Expandable title={`${lake.name}: land cover by year`}>
              {() => <HistoryChart rows={history.data ?? []} years={years} year={year} onYear={onYear} />}
            </Expandable>
          )}

          <h3 className="subhead">Alerts</h3>
          {alerts.loading && <Loading what="alerts" />}
          {alerts.data && <LakeAlerts alerts={alerts.data} />}
          <p className="panel__note">
            Outline: {lake.source}. Alerts are leads to verify on the ground: drained or dry beds can also mean desilting
            or restoration.
          </p>
        </>
      )}
    </section>
  )
}
