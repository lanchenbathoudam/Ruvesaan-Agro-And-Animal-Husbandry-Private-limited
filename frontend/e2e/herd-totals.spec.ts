import { test, expect } from '@playwright/test'

const USER = { id: 1, username: 'rec', first_name: 'Farm', last_name: 'Recorder', role: 'RECORDER' }

test.use({ viewport: { width: 390, height: 900 } })

test('whole-herd totals load and save', async ({ page }) => {
  await page.addInitScript(u => {
    localStorage.setItem('dairytrack_access_token', 't')
    localStorage.setItem('dairytrack_refresh_token', 't')
    localStorage.setItem('dairytrack_user', JSON.stringify(u))
  }, USER)

  let posted: unknown = null
  await page.route('**/api/**', route => {
    const url = route.request().url()
    if (url.includes('/auth/me')) return route.fulfill({ json: USER })
    if (url.includes('/production/collections/set-total/')) {
      posted = route.request().postDataJSON()
      return route.fulfill({ json: {} })
    }
    if (url.includes('/production/collections/'))
      return route.fulfill({ json: { count: 1, results: [{ session: 'MORNING', measured_total_litres: '120.50' }] } })
    return route.fulfill({ json: { count: 0, results: [] } })
  })

  await page.goto('/milk-entry')
  await expect(page.getByText('Whole-herd milk total')).toBeVisible()
  await expect(page.locator('#herd-total-MORNING')).toHaveValue('120.5')
  await expect(page.locator('#herd-total-EVENING')).toHaveValue('')

  await page.locator('#herd-total-EVENING').fill('98.25')
  await page.getByRole('button', { name: 'Save' }).nth(1).click()
  await expect(page.getByText('Evening total saved: 98.25 L.')).toBeVisible()
  expect(posted).toMatchObject({ session: 'EVENING', measured_total_litres: '98.25' })
  await expect(page.getByText('Day total (morning + evening)')).toBeVisible()

  await page.locator('#herd-total-EVENING').scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'e2e/screenshots/herd-totals-390.png' })
})
