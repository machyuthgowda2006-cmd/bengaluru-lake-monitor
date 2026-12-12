import { useApi, type Overview } from '../lib/api'
import { useReducedMotionFlag } from '../lib/motion'
import ShapeGrid from './bits/ShapeGrid'
import { OverviewCards } from './OverviewCards'
import { Loading } from './Status'

export function OverviewPage() {
  const { data, error, loading } = useApi<Overview>('/api/overview')
  const reduced = useReducedMotionFlag()
  return (
    // focusable so keyboard users can scroll it when it is taller than the screen (phones)
    <section className="panel" aria-labelledby="overview-h" tabIndex={0}>
      <p className="eyebrow">Overview</p>
      <h2 id="overview-h">Lake status, {data ? `${data.years[0]}–${data.years.at(-1)}` : '2017–2025'}</h2>
      {loading && <Loading what="lake status" />}
      {error && <p className="panel__note" role="alert">Data not available yet: {error}</p>}
      {data && (
        <>
          <div className="stats-wrap">
            {/* Decorative: a faint hexagon grid that lights up under the pointer; still when motion is reduced. */}
            <ShapeGrid
              className="stats-grid"
              shape="hexagon"
              cellSize={26}
              direction="diagonal"
              speed={reduced ? 0 : 0.15}
              lineColor="rgba(67, 211, 230, 0.10)"
              hoverColor="#43d3e6"
              fillOpacity={0.08}
              glow={0.2}
              radius={1.2}
              clickCascade={false}
              intro={!reduced}
              paused={reduced}
            />
          <dl className="stats">
            <div>
              <dt>Lakes tracked</dt>
              <dd className="data">{data.lakes}</dd>
            </div>
            <div>
              <dt>Satellite scenes (U-Net)</dt>
              <dd className="data">{data.scenes}</dd>
            </div>
            <div>
              <dt>Alerts to check</dt>
              <dd className="data">{data.alerts_needing_check}</dd>
            </div>
          </dl>
          </div>
          <p className="panel__note">
            U-Net (v2) alerts. The simpler v1 rules flag {data.alerts_rules_v1} on the same lakes.
          </p>
          <p className="panel__lead">
            Alerts on <strong>{data.lakes_with_alerts.join(', ') || 'no lakes'}</strong>. Each one is a lead to verify on
            the ground, not proof of encroachment: drained or dry beds can also mean desilting or restoration.
          </p>
          <p className="panel__note">No alert: {data.steady_lakes.join(', ')}.</p>
          <OverviewCards data={data} reduced={reduced} />
        </>
      )}
    </section>
  )
}
