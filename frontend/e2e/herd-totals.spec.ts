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
      return route.fulfill({ json: { count: 1, results: [{ collection_date: new Date().toISOString().split('T')[0], session: 'MORNING', measured_total_litres: '120.50' }] } })
    return route.fulfill({ json: { count: 0, results: [] } })
  })

  await page.goto('/milk-entry')
  await expect(page.getByText('Whole-herd milk total')).toBeVisible()
  // The page shows one session at a time (default depends on the clock), so pick each explicitly.
  await page.getByRole('button', { name: 'Morning', exact: true }).click()
  await expect(page.locator('#herd-total-MORNING')).toHaveValue('120.5')
  await page.getByRole('button', { name: 'Evening', exact: true }).click()
  await expect(page.locator('#herd-total-EVENING')).toHaveValue('')

  await page.locator('#herd-total-EVENING').fill('98.25')
  await page.locator('#herd-total-EVENING').locator('xpath=../..').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Evening total saved: 98.25 L.')).toBeVisible()
  expect(posted).toMatchObject({ session: 'EVENING', measured_total_litres: '98.25' })
  await expect(page.getByText('Day total (morning + evening)')).toBeVisible()

  await page.locator('#herd-total-EVENING').scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'e2e/screenshots/herd-totals-390.png' })
})

test('no NaN and fields stay editable when the backend has no total yet', async ({ page }) => {
  await page.addInitScript(u => {
    localStorage.setItem('dairytrack_access_token', 't')
    localStorage.setItem('dairytrack_refresh_token', 't')
    localStorage.setItem('dairytrack_user', JSON.stringify(u))
  }, USER)
  await page.route('**/api/**', route => {
    const url = route.request().url()
    if (url.includes('/auth/me')) return route.fulfill({ json: USER })
    // Old backend: collection rows without measured_total_litres
    if (url.includes('/production/collections/'))
      return route.fulfill({ json: { count: 1, results: [{ collection_date: '2026-12-04', session: 'MORNING' }] } })
    return route.fulfill({ json: { count: 0, results: [] } })
  })
  await page.goto('/milk-entry')
  await page.getByRole('button', { name: 'Morning', exact: true }).click()
  const morning = page.locator('#herd-total-MORNING')
  await expect(morning).toHaveValue('')
  await morning.fill('150')
  await expect(morning).toHaveValue('150')
  await expect(page.locator('body')).not.toContainText('NaN')
})

test('per-cow section is optional and collapsed by default', async ({ page }) => {
  await page.addInitScript(u => {
    localStorage.setItem('dairytrack_access_token', 't')
    localStorage.setItem('dairytrack_refresh_token', 't')
    localStorage.setItem('dairytrack_user', JSON.stringify(u))
  }, USER)
  await page.route('**/api/**', route =>
    route.request().url().includes('/auth/me') ? route.fulfill({ json: USER }) : route.fulfill({ json: { count: 0, results: [] } }))
  await page.goto('/milk-entry')
  await expect(page.getByText('Cows in Active Milking')).toHaveCount(0)
  await page.getByRole('button', { name: /Per-cow breakdown/ }).click()
  await expect(page.getByText(/Cows in Active Milking/i)).toBeVisible()
})
