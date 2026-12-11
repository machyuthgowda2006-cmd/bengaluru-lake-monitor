# Bengaluru Lake Monitoring: project instructions

Read `docs/PROJECT_MEMORY.md` first, then the doc for your area. Update `docs/PROGRESS.md` and
`docs/DECISIONS.md` at the end of each phase.

- `_source/lake-watch/` is the read-only copy of the supplied pipeline. Do not edit it; copy what you need.
- Never invent numbers. Every figure shown must trace to a file or DB row built from `_source` data.
- `_source/lake-watch/outputs/lakewatch.db` and `outputs/results.json` are SIMULATED. Never present as real.
- Alerts are leads (NEEDS_HUMAN_CHECK), never proof of encroachment.
- Do not load `.pt`/`.joblib` model files except with safe loaders (`torch.load(weights_only=True)`).
- No paid services or credits without the owner's explicit yes.
- UI work follows `docs/UI_UX_ACCESSIBILITY_AND_MOTION_SPEC.md` (WCAG 2.2 AA, reduced motion, keyboard, no overflow). Run `npm run test:e2e` in `frontend/` after UI changes.
