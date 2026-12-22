import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { seed } from './fixtures/mockApi'

const PAGES = [
  '/dashboard',
  '/cows',
  '/milk-entry',
  '/records',
  '/supply',
  '/payments',
  '/store',
  '/expenses',
  '/settings',
]

test.describe('Accessibility (axe)', () => {
  for (const path of PAGES) {
    test(`${path} has no serious or critical axe violations`, async ({ page, viewport }) => {
      test.skip((viewport?.width ?? 0) !== 1280, 'run once on desktop viewport')
      await seed(page, 'light')
      await page.goto(path)
      await page.waitForLoadState('networkidle')

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze()

      const serious = results.violations.filter(
        v => v.impact === 'serious' || v.impact === 'critical',
      )
      expect(
        serious.map(v => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          nodes: v.nodes.slice(0, 3).map(n => n.target),
        })),
        `Serious/critical a11y violations on ${path}`,
      ).toEqual([])
    })
  }
})
