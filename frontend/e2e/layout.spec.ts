import { test, expect } from '@playwright/test'
import { seed } from './fixtures/mockApi'

// Phase 2 "done when" checks. Each project in playwright.config.ts is a device size.

test.describe('Phase 2 layout', () => {
  test('2.4 header is one compact bar on phones (<= 56px)', async ({ page, viewport }) => {
    test.skip((viewport?.width ?? 0) >= 640, 'phone only')
    await seed(page, 'light')
    await page.goto('/dashboard')
    const bar = page.locator('.app-topbar')
    await expect(bar).toBeVisible()
    const box = await bar.boundingBox()
    expect(box!.height).toBeLessThanOrEqual(56)
    // only one header: no second bar above the content
    await expect(page.locator('main > div.glass')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible()
  })

  test('2.5 landscape phone leaves >= 250px of content visible', async ({ page, viewport }) => {
    test.skip(!viewport || viewport.height > 500 || viewport.width <= viewport.height, 'landscape phone only')
    await seed(page, 'light')
    await page.goto('/dashboard')
    const nav = await page.getByRole('navigation', { name: 'Primary' }).boundingBox()
    const bar = await page.locator('.app-topbar').evaluate(el => getComputedStyle(el).position)
    expect(bar).toBe('static')
    expect(viewport!.height - nav!.height).toBeGreaterThanOrEqual(250)
  })

  test('2.6 content is >= 900px wide at 1024px', async ({ page, viewport }) => {
    test.skip(viewport?.width !== 1024, '1024px only')
    await seed(page, 'light')
    await page.goto('/dashboard')
    await expect(page.locator('aside')).not.toBeInViewport()
    const main = await page.locator('main').boundingBox()
    expect(main!.width).toBeGreaterThanOrEqual(900)
  })

  test('2.2 Cows search does not overflow', async ({ page }) => {
    await seed(page, 'light')
    await page.goto('/cows')
    const input = page.getByPlaceholder(/Search by tag/)
    const box = await input.boundingBox()
    const vw = page.viewportSize()!.width
    expect(box!.x + box!.width).toBeLessThanOrEqual(vw)
  })

  test('2.8 low-priority columns hidden on tablets, shown on phones and desktop', async ({ page, viewport }) => {
    const w = viewport?.width ?? 0
    await seed(page, 'light')
    await page.goto('/records')
    await page.waitForLoadState('networkidle')
    const notes = page.locator('td[data-label="Notes"]').first()
    if (w >= 640 && w < 1024) await expect(notes).toBeHidden()
    else await expect(notes).toBeVisible()
  })

  test('2.8 key table data needs no horizontal scroll at 768px', async ({ page, viewport }) => {
    test.skip(viewport?.width !== 768, '768px only')
    await seed(page, 'light')
    for (const path of ['/records', '/supply', '/payments', '/store', '/expenses']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(over, path).toBeLessThanOrEqual(0)
      const tableScroll = await page.evaluate(() => {
        const t = document.querySelector('table')
        const box = t?.parentElement
        return box ? box.scrollWidth - box.clientWidth : 0
      })
      expect(tableScroll, `${path} table scrolls`).toBeLessThanOrEqual(0)
    }
  })

  test('2.7 bottom nav grows with large text instead of clipping', async ({ page, viewport }) => {
    test.skip((viewport?.width ?? 0) >= 1280, 'nav hidden on desktop')
    await seed(page, 'light')
    await page.goto('/dashboard')
    const nav = page.getByRole('navigation', { name: 'Primary' })
    const before = (await nav.boundingBox())!.height
    await page.addStyleTag({ content: '.app-bottom-nav span.nav-label { font-size: 22px !important }' })
    const after = (await nav.boundingBox())!.height
    expect(after).toBeGreaterThanOrEqual(before)
    const clipped = await nav.evaluate(el => el.scrollHeight > el.clientHeight + 1)
    expect(clipped).toBe(false)
  })
})
