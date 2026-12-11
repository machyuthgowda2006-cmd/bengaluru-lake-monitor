// Typed access to the read API (docs/API_SPECIFICATION.md). No mock data: if the API
// is not ready, callers get the error and show it.
import { useEffect, useState } from 'react'

export type Method = 'unet_v2' | 'rules_v1'

export interface LakeSummary {
  lake_id: string
  name: string
  mapped_ha: number
  centroid_lat: number
  centroid_lon: number
  has_v1: boolean
  source: string
  open_alerts: number
  latest_year: number | null
  latest_water_ha: number | null
}

export interface LakeWindow {
  crs: string
  utm_bounds: [number, number, number, number]
  bounds_ll: [number, number, number, number]
  width: number
  height: number
  image_scale: number
}

export interface LakeDetail extends LakeSummary {
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: unknown }
  window: LakeWindow
  outline_norm: number[][][]
}

export interface CityYear {
  year: number
  scene: string
  date: string
  cloud_pct: number
  rgb_url: string
  class_url: string
}

export interface CityMeta {
  crs: string
  utm_bounds: [number, number, number, number]
  bounds_ll: [number, number, number, number]
  width: number
  height: number
  years: CityYear[]
}

export interface Overview {
  lakes: number
  scenes: number
  years: number[]
  observations: number
  alerts_total: number
  alerts_needing_check: number
  alerts_rules_v1: number
  lakes_with_alerts: string[]
  steady_lakes: string[]
}

export async function getJSON<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { signal })
  if (!res.ok) {
    let detail = `HTTP ${res.status}`
    try {
      const body = (await res.json()).detail
      // FastAPI sends a string for HTTPException, a list of {msg} for validation errors (422)
      if (typeof body === 'string') detail = body
      else if (Array.isArray(body) && body[0]?.msg) detail = `${detail}: ${body[0].msg}`
    } catch {
      /* body was not JSON; keep the status text */
    }
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

export type Loadable<T> = { data: T | null; error: string | null; loading: boolean }

/** `keep`: while a new path loads, keep showing the previous data (used for refreshes after a change). */
export function useApi<T>(path: string | null, keep = false): Loadable<T> {
  const [state, setState] = useState<Loadable<T>>({ data: null, error: null, loading: !!path })
  useEffect(() => {
    if (!path) return
    const ctl = new AbortController()
    setState((s) => ({ data: keep ? s.data : null, error: null, loading: true }))
    getJSON<T>(path, ctl.signal)
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((e: Error) => {
        if (e.name !== 'AbortError') setState({ data: null, error: e.message, loading: false })
      })
    return () => ctl.abort()
  }, [path, keep])
  return state
}

export interface YearRow {
  year: number
  method: Method
  scenes: number
  water_ha: number | null
  water_spread: number | null
  vegetation_ha: number | null
  vegetation_spread: number | null
  built_ha: number | null
  built_spread: number | null
  dry_ha: number | null
  dry_spread: number | null
}

export interface SceneImage {
  date: string
  year: number
  method: Method
  scene_id: string
  cloud_pct: number | null
  skipped: boolean
  rgb_url: string | null
  class_url: string | null
}

export interface Alert {
  alert_id: number
  lake_id: string
  lake_name: string
  year: number
  date: string | null
  method: Method
  kind: string
  value: number | null
  message: string
  evidence: Record<string, unknown>
  confidence: 'low' | 'medium' | 'high'
  confidence_note: string
  status: string
  review_note: string | null
  review_evidence?: string | null
  reviewed_by: string | null
  reviewed_at: string | null
}

export interface Scene {
  scene_id: string
  date: string
  year: number
  product: string
  offset_removed: boolean | null
  lakes_observed: number
  lakes_skipped: number
  mean_lake_cloud_pct: number | null
  city_rgb_url: string | null
  city_class_url: string | null
}

export interface LakeYearRow extends YearRow {
  lake_id: string
  name: string
  mapped_ha: number
}

export interface Fact {
  key: string
  value: unknown
  source_file: string
}

export interface CheckResult {
  compared?: number
  max_abs_diff?: number
  tolerance?: number
  out_of_tolerance?: unknown[]
  only_ours?: unknown[]
  only_supplied?: unknown[]
  rows?: number
  expected?: number
}
export type Verification = { passed: boolean } & Record<string, CheckResult | boolean>
