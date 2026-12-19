import { test, expect } from '@playwright/test'
import { seed } from './fixtures/mockApi'
import { findOverflow } from './helpers'

const PAGES = [
  '/dashboard', '/cows', '/milk-entry', '/records', '/analytics', '/supply', '/payments',
  '/store', '/expenses', '/expenses/ai', '/reports', '/assistant', '/settings',
]
const THEMES = ['light', 'dark'] as const

const slug = (path: string) => (path === '/dashboard' ? 'home' : path.replace(/^\//, '').replace(/\//g, '-'))

// Each Playwright project (see playwright.config.ts) is a device size, so
// this one spec runs on every phone, tablet and desktop we care about.
for (const theme of THEMES) {
  test.describe(`${theme} theme`, () => {
    for (const path of PAGES) {
      test(`${path} fits the screen`, async ({ page }, info) => {
        await seed(page, theme)
        await page.goto(path)
        await page.waitForLoadState('networkidle')
        // Landed on the page, not bounced to login or a blank shell.
        await expect(page.locator('main')).toContainText(/\S{3,}/)
        expect(new URL(page.url()).pathname).toBe(path)

        // Chromium cannot take screenshots over 32767px tall (a long stacked-card list on a phone),
        // so for very tall pages capture the top of the page only.
        // The limit is in device pixels, so multiply by the pixel ratio (iPhone 14 renders at 3x).
        const fullHeight = await page.evaluate(() => document.documentElement.scrollHeight * window.devicePixelRatio)
        await page.screenshot({
          path: `e2e/screenshots/${info.project.name}/${theme}-${slug(path)}.png`,
          fullPage: fullHeight <= 30000,
          animations: 'disabled',
        })

        const { pageOverflow, hits } = await findOverflow(page)
        expect.soft(hits, `elements sticking out past the screen edge:\n${JSON.stringify(hits, null, 2)}`).toEqual([])
        expect(pageOverflow, 'page scrolls horizontally').toBeLessThanOrEqual(0)
      })
    }
  })
}

test.describe('empty data', () => {
  for (const path of PAGES) {
    test(`${path} fits the screen with no data`, async ({ page }) => {
      await seed(page, 'light', { empty: true })
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const { pageOverflow, hits } = await findOverflow(page)
      expect.soft(hits, JSON.stringify(hits, null, 2)).toEqual([])
      expect(pageOverflow).toBeLessThanOrEqual(0)
    })
  }
})

test.describe('navigation', () => {
  test('every page is reachable from the menu', async ({ page, viewport }) => {
    const expected: [string, string][] = [
      ['/store', 'Farm Store'], ['/expenses', 'Expenses'], ['/assistant', 'AI Assistant'],
    ]
    const vw = viewport?.width ?? 0
    const desktopSidebar = vw >= 1280
    const aside = page.locator('aside')
    await seed(page, 'light')
    for (const [href, label] of expected) {
      // start each page from a fresh load so no drawer or route state leaks between iterations
      await page.goto('/dashboard')
      await page.waitForLoadState('networkidle')
      if (!desktopSidebar) {
        await page.getByRole('button', { name: 'Open menu' }).or(page.getByRole('button', { name: 'More' })).first().click()
        // wait until the drawer has finished sliding in (fully inside the screen)
        await expect.poll(async () => {
          const b = (await aside.boundingBox())!
          return b.x >= -1 && b.x + b.width <= vw + 1
        }, { timeout: 15000 }).toBe(true)
      }
      await aside.locator(`a[href="${href}"]`).first().click()
      await expect(page).toHaveURL(new RegExp(`${href}$`))
      await expect(page.locator('main')).toContainText(label.split(' ')[0], { ignoreCase: true, timeout: 15000 })
      if (!desktopSidebar) {
        // closed drawer sits at x <= -width; allow a 1px sub-pixel overlap
        await expect.poll(async () => { const b = (await aside.boundingBox())!; return b.x + b.width }, { timeout: 15000 }).toBeLessThanOrEqual(1)
      }
    }
  })

  test('bottom tab bar shows on small screens and hides on large', async ({ page, viewport }) => {
    await seed(page, 'light')
    await page.goto('/dashboard')
    const nav = page.getByRole('navigation', { name: 'Primary' })
    if ((viewport?.width ?? 0) < 1280) await expect(nav).toBeVisible()
    else await expect(nav).toBeHidden()
  })

  test('drawer locks scroll and closes on navigation', async ({ page, viewport }) => {
    test.skip((viewport?.width ?? 0) >= 1280, 'drawer only exists below the desktop breakpoint')
    await seed(page, 'light')
    await page.goto('/dashboard')
    await page.getByRole('button', { name: 'More' }).click()
    await expect.poll(async () => (await page.locator('aside').boundingBox())!.x, { timeout: 15000 }).toBeGreaterThanOrEqual(-1)
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')
    await page.locator('aside a[href="/cows"]').first().click()
    await expect(page).toHaveURL(/\/cows$/)
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
  })
})
