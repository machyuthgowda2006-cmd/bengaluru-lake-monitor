// "No horizontal scrollbar at any tested width (320–1440 px)", nothing pushed out of a panel, and the map
// legend never covers a panel (it would hide and block whatever sits at the panel's bottom edge).
import { expect, test } from '@playwright/test'
import { open, ROUTES, WIDTHS } from './helpers'

for (const vp of WIDTHS) {
  for (const route of ROUTES) {
    test(`${route} fits ${vp.name} (${vp.width}px)`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await open(page, route)
      const m = await page.evaluate(() => {
        const panel = document.querySelector('.stage .panel, .stage .home') as HTMLElement
        return {
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          panelOverflow: panel.scrollWidth - panel.clientWidth,
          panelRight: panel.getBoundingClientRect().right - window.innerWidth,
          legendOverlap: (() => {
            const legend = document.querySelector('.legend')?.getBoundingClientRect()
            if (!legend) return 0
            return Math.max(0, ...[...document.querySelectorAll('.stage__year, .stage__pages > .panel, .home .card, .home .hpanel')].map((el) => {
              const r = el.getBoundingClientRect()
              const w = Math.min(r.right, legend.right) - Math.max(r.left, legend.left)
              const h = Math.min(r.bottom, legend.bottom) - Math.max(r.top, legend.top)
              return w > 0 && h > 0 ? Math.round(w * h) : 0
            }))
          })(),
        }
      })
      expect(m.docOverflow, 'page is wider than the viewport').toBeLessThanOrEqual(0)
      expect(m.panelOverflow, 'content sticks out of the panel').toBeLessThanOrEqual(1)
      expect(m.panelRight, 'panel runs off the right edge').toBeLessThanOrEqual(0)
      expect(m.legendOverlap, 'the map legend covers part of a panel (px²)').toBe(0)
    })
  }
}
