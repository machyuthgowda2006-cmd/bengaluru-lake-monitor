// Plain-language names for codes that come from the database.
import type { Method } from './api'

export const METHOD_LABEL: Record<Method, string> = { unet_v2: 'U-Net (v2)', rules_v1: 'Rules (v1)' }

export const ALERT_KIND: Record<string, string> = {
  OPEN_WATER_DROP: 'Open water dropped',
  DRY_BED: 'Dry lake bed',
  DRY_OR_BUILT_INSIDE: 'Dry or built-up ground inside the outline',
  WEED_COVER: 'Weed cover',
}

export const STATUS_LABEL: Record<string, string> = {
  NEEDS_HUMAN_CHECK: 'Needs a ground check',
  CONFIRMED: 'Confirmed by a reviewer',
  DISMISSED: 'Dismissed after review',
}

export const CLASSES = [
  { key: 'water_ha', label: 'Water', token: '--water' },
  { key: 'vegetation_ha', label: 'Vegetation', token: '--vegetation' },
  { key: 'built_ha', label: 'Built-up', token: '--built' },
  { key: 'dry_ha', label: 'Dry ground', token: '--dry' },
] as const
