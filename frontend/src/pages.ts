// The dashboard pages. `phase` says when a page gets its real content (docs/DEVELOPMENT_PLAN.md),
// so unfinished pages say so plainly instead of showing placeholder numbers.
export interface PageDef {
  path: string
  label: string
  group: 'Monitor' | 'Analyse' | 'Data'
  summary: string
  phase: string
}

export const PAGES: PageDef[] = [
  { path: '/overview', label: 'Overview', group: 'Monitor', phase: 'done', summary: 'City-wide status of all 16 lakes.' },
  { path: '/map', label: '3D map', group: 'Monitor', phase: 'done', summary: 'Fly over the study area and pick a lake.' },
  { path: '/lakes', label: 'Lake explorer', group: 'Monitor', phase: 'done', summary: 'One lake: imagery, classes and history.' },
  { path: '/alerts', label: 'Alerts', group: 'Monitor', phase: 'done', summary: 'Changes that held for two years, with evidence.' },
  { path: '/rain', label: 'Rain', group: 'Monitor', phase: 'done', summary: 'Rain forecast and weather now per lake, heavy-rain advisories and cyclones near India.' },
  { path: '/telegram', label: 'Telegram alerts', group: 'Monitor', phase: 'done', summary: 'Real alerts to your own Telegram chat, free.' },
  { path: '/sms', label: 'SMS demo', group: 'Monitor', phase: 'done', summary: 'Text-message alerts in demo mode: nothing is sent.' },
  { path: '/satellite', label: 'Satellite images', group: 'Analyse', phase: 'done', summary: 'Every scene used, true colour and classes.' },
  { path: '/change', label: 'Historical change', group: 'Analyse', phase: 'done', summary: 'Compare any two years for a lake.' },
  { path: '/cover', label: 'Water & vegetation', group: 'Analyse', phase: 'done', summary: 'Open water versus vegetation, lake by lake.' },
  { path: '/timelapse', label: 'Time-lapse', group: 'Analyse', phase: 'done', summary: '2017 to 2025, scene by scene.' },
  { path: '/sources', label: 'Data & sources', group: 'Data', phase: 'done', summary: 'Where every number comes from, and its limits.' },
  { path: '/trace', label: 'Ground truth', group: 'Data', phase: 'done', summary: 'Trace water by hand; score the models.' },
  { path: '/reports', label: 'Reports', group: 'Data', phase: 'done', summary: 'PDF, CSV and GeoJSON downloads.' },
  { path: '/admin', label: 'Admin & settings', group: 'Data', phase: 'done', summary: 'Accounts, uploads and alert review.' },
]
