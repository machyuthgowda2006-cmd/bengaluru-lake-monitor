# UI/UX, accessibility and motion spec

Supplement from the owner (2026-12-11), applied on top of the agreed architecture. It adds a quality
layer; it does not change the stack or remove features. Target: WCAG 2.2 AA, WAI-ARIA Authoring Practices.

## Acceptance criteria and how each is checked

| # | Criterion | How it is met | Checked by |
|---|-----------|---------------|------------|
| 1 | No horizontal scrollbar at 320–1440 px; nothing pushed out of a panel | Fluid widths (`min()`, `%`, rem), grid `auto-fit`, wide tables scroll inside their own focusable box, `img, video { max-width: 100% }` | `e2e/layout.spec.ts` (9 pages × 320/768/1440) |
| 2 | Zoom to 200 % keeps everything usable | Viewport meta allows zoom (no `maximum-scale`/`user-scalable=no`); at 200 % a 1440 px window is 720 CSS px, which gets the phone layout tested in #1 | layout spec at 320 and 768 |
| 3 | Every control reachable by Tab with a visible focus ring | Native `<button>`, `<a>`, `<select>`, `<input>` only; global `:focus-visible` 2 px cyan outline; skip link is first in the tab order | `e2e/keyboard.spec.ts` (skip link), axe |
| 4 | Custom widgets follow ARIA patterns | Year bar and segmented controls are `radiogroup`/`radio` with one tab stop and arrow/Home/End keys; motion toggle is `role="switch"` with `aria-checked`; toggles use `aria-pressed` | keyboard spec (year bar) |
| 5 | Dialogs trap focus, close on Esc or outside click, return focus | "View larger" uses a native modal `<dialog>` (page behind is inert), explicit Tab/Shift+Tab cycling inside, backdrop click closes, focus goes back to the opener | keyboard spec (dialog) |
| 6 | Map controls work without a mouse | 3D map page has Zoom in, Zoom out and Re-centre buttons; lakes can be picked from a list; the year bar drives the map | keyboard spec (map buttons) |
| 7 | Images, maps and charts can be viewed large | "View larger" on lake imagery, the two-year comparison, the time-lapse image and the land-cover chart | keyboard spec (dialog) |
| 8 | Landmarks and names | `nav` (sidebar), `main#main`, one `h1` (sidebar title; the intro title is decorative), named regions for scrollable tables; every button has visible text that is part of its accessible name | `e2e/a11y.spec.ts` (axe, WCAG 2.0–2.2 A/AA, every page incl. reports, admin, trace) and `e2e/login.spec.ts` (login page) |
| 9 | Dynamic changes are announced | Loading lines are `role="status"`; errors `role="alert"`; alert counts and the time-lapse caption are `aria-live="polite"` | axe, manual |
| 10 | Info never by colour alone | Classes always have a text legend; the land-cover chart has a hidden data table; alert confidence is written out; cover bars carry their numbers in text | manual |
| 11 | Motion respects the user | OS `prefers-reduced-motion` honoured; an in-app **Reduce motion** switch overrides it (stored on the device, class `reduce-motion` on `<html>`); reduced motion skips the intro flight, camera flights and the scan sweep, and shortens all CSS motion to 1 ms | `e2e/motion.spec.ts` |
| 12 | No autoplaying long animation; pausable | The time-lapse starts only on Play and has Pause; the intro (14 s) has Skip and is not replayed in the same session | motion spec |
| 13 | No flashing | Nothing flashes; the scan line is a single sweep, under one flash per second | manual |
| 14 | Animation is cheap and short | Only `transform` and `opacity` are animated (panel enter 0.28 s, dialog 0.2 s, button press 0.12 s, chart bar fade 0.2 s); colour changes are instant | code review |
| 15 | Consistent control states | One language for hover (lift/colour), focus (ring), pressed (`translateY(1px) scale(.98)`), disabled (40 % opacity, not-allowed cursor), loading (text + pulse), error (text, `role="alert"`) | manual |

## Running the checks

```powershell
cd frontend; npm test            # unit tests (node:test)
cd frontend; npm run test:e2e    # browser tests (Playwright + axe, uses installed Edge)
```

The browser tests start their own API on :8010 and Vite on :5174, so they never talk to anything else
running on the usual dev ports.

## Not covered automatically

- Real touch gestures and screen-reader output (NVDA/Narrator): check by hand before the demo.
- Contrast of text over the live 3D map: panels use an opaque-enough glass background; axe checks text
  contrast against the panel colour, not against the moving map behind it.
- The 3D canvas itself is `aria-hidden`: everything it shows is also in the panels.

## Change log

- 2026-12-11: spec created. Added skip link, `h1`, Reduce-motion switch, map buttons, "View larger" dialog
  with focus trap, loading/error lines, control states, panel/dialog motion, focusable scrollable tables.
  Fixed: deep links to `/lakes` and the other new pages redirected to Overview while data loaded; the hidden
  chart table widened the panel at 320 px; two buttons whose spoken name did not contain their visible text.
- 2026-12-11 (review): every button radio group now has one Tab stop and arrow/Home/End keys (`lib/radioGroup.ts`);
  colour transitions removed (only transform/opacity animate); change table colours made neutral (sign shows
  direction). Browser tests 52 → 90: offline/errors (`e2e/health.spec.ts`), every control (`e2e/controls.spec.ts`),
  200 % zoom (720×450) and 1920 px layouts. Full findings: `docs/REVIEW_PHASE7.md`.
