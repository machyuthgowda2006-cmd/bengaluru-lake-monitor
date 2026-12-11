// Automated WCAG 2.2 A/AA audit (axe-core) of every page, desktop and phone. Fails on serious/critical issues.
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { open, OTHER_ROUTES, ROUTES } from './helpers'

for (const vp of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'phone', width: 375, height: 812 }]) {
  for (const route of [...ROUTES, ...OTHER_ROUTES]) {
    test(`${route} has no serious accessibility issues (${vp.name})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await open(page, route)
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .exclude('canvas') // the 3D scene is decorative (aria-hidden); its content is in the panels
        .analyze()
      const bad = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      const report = bad.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.map((n) => n.target.join(' ')).join('\n  ')}`)
      expect(report, report.join('\n')).toEqual([])
    })
  }
}
