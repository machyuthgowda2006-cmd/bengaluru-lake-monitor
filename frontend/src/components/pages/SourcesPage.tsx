// Where every number comes from, how good the model is on held-out data, the check that this app
// reproduces the supplied results, and the limits of the method.
import { Loading } from '../Status'
import { useApi, type CheckResult, type Fact, type Verification } from '../../lib/api'

type Metrics = {
  models: Record<'unet' | 'gbm', { iou: Record<string, number>; macro_iou: number; accuracy: number }>
  split: { test_blocks: number; val_blocks: number }
  majority_class_accuracy: number
  water: Record<string, { iou: number; precision: number; recall: number; f1: number }>
}

const WATER_METHODS: [string, string][] = [
  ['unet', 'U-Net (v2)'],
  ['gbm', 'Gradient boosting'],
  ['ndwi', 'NDWI > 0'],
  ['mndwi', 'MNDWI > 0'],
  ['scl', 'Sentinel-2 SCL water class'],
]
const CHECK_LABEL: Record<string, string> = {
  'v1 rows': 'v1 lake measurements',
  'v1 alerts': 'v1 alerts',
  'v2 scene rows': 'U-Net per-scene measurements',
  'v2 yearly': 'U-Net yearly figures',
  'v2 alerts': 'U-Net alerts',
  'database yearly (v2)': 'Database vs rebuilt yearly figures',
  'database alerts': 'Database alerts',
}
const pct = (v: number) => `${(v * 100).toFixed(1)}%`

export function SourcesPage() {
  const facts = useApi<Fact[]>('/api/facts')
  const ver = useApi<Verification>('/api/verification')
  const fact = (k: string) => facts.data?.find((f) => f.key === k)
  const m = fact('ml_test_metrics')?.value as Metrics | undefined
  const v2dl = fact('v2_download')?.value as { full: number; win: number; scenes: number } | undefined
  const v1dl = fact('v1_download')?.value as { saving_pct: number } | undefined
  const gb = (b: number) => `${(b / 1e9).toFixed(2)} GB`

  return (
    <section className="panel panel--wide panel--scroll" aria-labelledby="src-h">
      <p className="eyebrow">Data &amp; sources</p>
      <h2 id="src-h">Where every number comes from</h2>

      <h3 className="subhead">Data</h3>
      <ul className="srclist">
        <li><strong>Sentinel-2 Level-2A</strong> (Copernicus, ESA), 10 m, 2017–2025, searched in January–April (every image used is from January–March)
          through the Earth Search STAC catalogue (Element 84, AWS). Only the study-area window of each image is read.
          {v2dl && <> {v2dl.scenes} scenes: {gb(v2dl.win)} read instead of {gb(v2dl.full)}.</>}
          {v1dl && <> v1 lake windows: {v1dl.saving_pct}% less than full scenes.</>}</li>
        <li><strong>Lake outlines</strong> © OpenStreetMap contributors (ODbL). Areas are counted in 10 m pixels (1 pixel = 0.01 ha).</li>
        <li><strong>ESA WorldCover</strong> 10 m land-cover maps 2020 and 2021, downloaded with the scenes as a reference layer.</li>
        <li><strong>Globe imagery</strong> (intro only, not measured): NASA Blue Marble and Black Marble, public domain.</li>
      </ul>

      <h3 className="subhead">How good is the model?</h3>
      {facts.loading && <Loading what="model figures" />}
      {facts.error && <p className="panel__note" role="alert">Figures not available: {facts.error}</p>}
      {m && (
        <>
          <p className="panel__note">
            Measured on held-out test blocks ({m.split.test_blocks} test, {m.split.val_blocks} validation blocks) that the
            models never trained on. IoU = overlap between predicted and reference pixels (1 = perfect). Always guessing
            the most common class scores {pct(m.majority_class_accuracy)} accuracy.
          </p>
          <div className="tablewrap" tabIndex={0} role="region" aria-label="Model accuracy table"><table className="datatable">
            <caption className="sr-only">Test-set IoU per class and accuracy</caption>
            <thead>
              <tr><th scope="col">Model</th><th scope="col" className="num">Water</th><th scope="col" className="num">Veg.</th>
                <th scope="col" className="num">Built</th><th scope="col" className="num">Dry</th><th scope="col" className="num">Accuracy</th></tr>
            </thead>
            <tbody>
              {(['unet', 'gbm'] as const).map((k) => (
                <tr key={k}>
                  <th scope="row">{k === 'unet' ? 'U-Net (v2)' : 'Gradient boosting'}</th>
                  {['water', 'vegetation', 'built', 'dry'].map((c) => (
                    <td key={c} className="data num">{m.models[k].iou[c].toFixed(2)}</td>
                  ))}
                  <td className="data num">{pct(m.models[k].accuracy)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div className="tablewrap" tabIndex={0} role="region" aria-label="Water detection table"><table className="datatable">
            <caption className="sr-only">Water detection on the test set</caption>
            <thead>
              <tr><th scope="col">Water detection</th><th scope="col" className="num">IoU</th>
                <th scope="col" className="num">Precision</th><th scope="col" className="num">Recall</th></tr>
            </thead>
            <tbody>
              {WATER_METHODS.filter(([k]) => m.water[k]).map(([k, label]) => (
                <tr key={k}>
                  <th scope="row">{label}</th>
                  <td className="data num">{m.water[k].iou.toFixed(2)}</td>
                  <td className="data num">{m.water[k].precision.toFixed(2)}</td>
                  <td className="data num">{m.water[k].recall.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="panel__note data">Source: {fact('ml_test_metrics')?.source_file}</p>
        </>
      )}

      <h3 className="subhead">Does this app reproduce the supplied results?</h3>
      {ver.error && <p className="panel__note">Verification not available: {ver.error}</p>}
      {ver.data && (
        <>
          <p className={`verdict ${ver.data.passed ? 'is-pass' : 'is-fail'}`} role="status">
            {ver.data.passed ? 'Passed' : 'Failed'}: rebuilt from the raw scenes and compared with the supplied CSV results.
          </p>
          <div className="tablewrap" tabIndex={0} role="region" aria-label="Verification table"><table className="datatable">
            <caption className="sr-only">Verification checks</caption>
            <thead>
              <tr><th scope="col">Check</th><th scope="col" className="num">Rows</th><th scope="col" className="num">Largest difference</th></tr>
            </thead>
            <tbody>
              {Object.entries(ver.data).filter(([k]) => k !== 'passed').map(([k, raw]) => {
                const c = raw as CheckResult
                return (
                  <tr key={k}>
                    <th scope="row">{CHECK_LABEL[k] ?? k}</th>
                    <td className="data num">{c.compared ?? `${c.rows}/${c.expected}`}</td>
                    <td className="data num">{c.max_abs_diff == null ? 'exact count' : `${c.max_abs_diff} (limit ${c.tolerance})`}</td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
          <p className="panel__note">Differences are in hectares (alerts: in the alert value).</p>
        </>
      )}

      <h3 className="subhead">Limits</h3>
      <ul className="srclist">
        <li>Alerts are leads to check on the ground. A drained or dry bed can mean desilting or restoration, not encroachment.</li>
        <li>One 10 m pixel is 0.01 ha: edges, narrow channels and lakes under 40 ha are measured less reliably (their alerts are marked low confidence).</li>
        <li>Only dry-season images are used, so the figures describe January–March, not the monsoon.</li>
        <li>Clouds: a lake is skipped in a scene when too much of it is cloudy, so some years rest on one scene.</li>
        <li>Outlines come from OpenStreetMap and may not match legal lake boundaries.</li>
      </ul>
    </section>
  )
}
