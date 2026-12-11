# Project memory: Bengaluru Lake Monitoring

Status: **Milestones A and B done (accounts, alert review, reports, uploads, ground-truth tracing); no traces yet. Open: GBM scoring decision, map/rain add-on questions.** UI rules: `docs/UI_UX_ACCESSIBILITY_AND_MOTION_SPEC.md`.

## What it is
A satellite-based lake health monitor and early-alert system for Bengaluru lakes, with a 3D interactive
web front end and a real backend. Built on the student's existing `lake-watch` pipeline (v1 + v2) which
already holds real Sentinel-2 results 2017–2025.

## Facts established from the files
- Years 2017–2025 are covered (one Feb scene per year per lake in v1; 2 dry-season scenes per year in v2).
- v1: 5 lakes, rule-based classes water/vegetation/dry, 45 windows on disk, 5 alerts.
- v2: 16 lakes, U-Net trained on ESA WorldCover labels, 4 classes (+built), 7 alerts. Raw v2 scenes are NOT on disk.
- v1 and v2 give different hectares for the same lake-year (different method and scenes). One must be primary.
- Bellandur/Varthur 2020–2023 drop matches public reports of BDA draining for desilting (per V2 doc; still to verify with sources).
- `outputs/lakewatch.db` is simulated data with real names: never show as real.
- No manual ground truth, no Random Forest on real data, no PDF report yet (the infographic claims them).
- Reference infographic numbers for Bellandur 2025 are invented; do not use them.

## Non-negotiable rules
- Every displayed number comes from a data file or the DB built from it; scripted check before release.
- Alerts are "leads to verify", status NEEDS_HUMAN_CHECK; dry land may be desilting/restoration.
- Relief from land-cover class is labelled "illustrative, not real elevation".
- Credits: Copernicus Sentinel data 2017–2025; © OpenStreetMap contributors (ODbL); ESA WorldCover (CC BY 4.0) if v2 used.
- No paid credits (Higgsfield etc.) without owner's yes and stated cost.
- Video reference (Fuselab Creative) is inspiration only.

See ASSET_INVENTORY.md, OPEN_QUESTIONS.md, PROGRESS.md.


## Milestone B notes
- `data/state.db` holds people's data (never rebuilt); `data/app.db` stays pipeline-only. See D26–D32.
- Accuracy figures exist only once the owner saves traces; never fill them in by hand.
