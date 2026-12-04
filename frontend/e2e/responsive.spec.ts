import { test, expect, Page } from '@playwright/test'

const WIDTHS = [360, 390, 768, 1024, 1440]
const PAGES = ['/', '/cows', '/milk-entry', '/records', '/analytics', '/supply', '/payments', '/reports', '/settings']
const THEMES = ['light', 'dark'] as const

const USER = { id: 1, username: 'admin', first_name: 'Farm', last_name: 'Admin', role: 'ADMIN' }

// Seed a session and stub the API so the suite runs without the Django backend.
// Replace the empty-list fallback with fixtures (see src/services/mockData.ts) for fuller screenshots.
async function seed(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript(([user, t]) => {
    localStorage.setItem('dairytrack_access_token', 'test')
    localStorage.setItem('dairytrack_refresh_token', 'test')
    localStorage.setItem('dairytrack_user', JSON.stringify(user))
    localStorage.setItem('theme', t as string)
    localStorage.setItem('dairytrack_theme', t as string)
    document.documentElement.classList.toggle('dark', t === 'dark')
  }, [USER, theme] as const)
  await page.route('**/api/**', route => {
    const url = route.request().url()
    if (url.includes('/auth/me')) return route.fulfill({ json: USER })
    return route.fulfill({ json: { count: 0, results: [] } })
  })
}

for (const theme of THEMES) {
  for (const width of WIDTHS) {
    test.describe(`${theme} @ ${width}px`, () => {
      test.use({ viewport: { width, height: 800 } })
      for (const path of PAGES) {
        test(`${path} has no horizontal scroll`, async ({ page }) => {
          await seed(page, theme)
          await page.goto(path)
          await page.waitForLoadState('networkidle')
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          )
          await page.screenshot({
            path: `e2e/screenshots/${theme}-${width}${path === '/' ? '-home' : path.replace('/', '-')}.png`,
            fullPage: true,
          })
          expect(overflow, 'page scrolls horizontally').toBeLessThanOrEqual(0)
        })
      }
    })
  }
}

test.describe('phone shell', () => {
  test.use({ viewport: { width: 390, height: 800 } })
  test('bottom tab bar visible on phones, hidden on desktop', async ({ page }) => {
    await seed(page, 'light')
    await page.goto('/')
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible()
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(page.getByRole('navigation', { name: 'Primary' })).toBeHidden()
  })
  test('drawer locks scroll and closes on navigation', async ({ page }) => {
    await seed(page, 'light')
    await page.goto('/')
    await page.getByRole('button', { name: 'More' }).click()
    expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')
    await page.locator('aside a[href="/cows"]').first().click()
    await expect(page).toHaveURL(/\/cows$/)
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
  })
})
