import { test, expect } from '@playwright/test'
import { seed } from './fixtures/mockApi'
import { findOverflow } from './helpers'

// Phase 1 exit criteria: / is the public landing shell, /login and /dashboard still work.

test.describe('public landing shell', () => {
  test('/ is public and links guests to login', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const cta = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Staff sign-in' })
    await expect(cta).toBeVisible()
    await cta.click()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('/ shows "Open dashboard" to a signed-in user, with no forced redirect', async ({ page }) => {
    await seed(page, 'light')
    await page.goto('/')
    await expect(page).toHaveURL(/\/$/)
    const cta = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Open dashboard' })
    await expect(cta).toBeVisible()
    await cta.click()
    await expect(page).toHaveURL(/\/dashboard$/)
  })

  test('/dashboard sends a signed-out visitor to login', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('/lab is not part of the production build', async ({ page }) => {
    await page.goto('/lab')
    await expect(page).toHaveURL(/\/$/)
  })

  for (const theme of ['light', 'dark'] as const) {
    test(`${theme} theme fits the screen`, async ({ page }) => {
      await page.addInitScript(t => localStorage.setItem('dairytrack_theme', t), theme)
      await page.goto('/')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const { pageOverflow, hits } = await findOverflow(page)
      expect(pageOverflow, 'page scrolls sideways').toBeLessThanOrEqual(0)
      expect(hits).toEqual([])
    })
  }
})
