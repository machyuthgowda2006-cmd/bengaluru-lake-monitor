// "No horizontal scrollbar at any tested width (320–1440 px)", and nothing pushed out of a panel.
import { expect, test } from '@playwright/test'
import { open, ROUTES, WIDTHS } from './helpers'

for (const vp of WIDTHS) {
  for (const route of ROUTES) {
    test(`${route} fits ${vp.name} (${vp.width}px)`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await open(page, route)
      const m = await page.evaluate(() => {
        const panel = document.querySelector('.stage .panel') as HTMLElement
        return {
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          panelOverflow: panel.scrollWidth - panel.clientWidth,
          panelRight: panel.getBoundingClientRect().right - window.innerWidth,
        }
      })
      expect(m.docOverflow, 'page is wider than the viewport').toBeLessThanOrEqual(0)
      expect(m.panelOverflow, 'content sticks out of the panel').toBeLessThanOrEqual(1)
      expect(m.panelRight, 'panel runs off the right edge').toBeLessThanOrEqual(0)
    })
  }
}
