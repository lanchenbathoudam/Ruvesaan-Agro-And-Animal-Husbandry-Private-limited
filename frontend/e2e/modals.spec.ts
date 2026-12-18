import { test, expect } from '@playwright/test'
import { seed } from './fixtures/mockApi'

// Every form dialog in the app: where to find it and how to open it.
const MODALS: { page: string; open: string | RegExp; nth?: number; title: RegExp }[] = [
  { page: '/cows', open: 'Register New Cow', title: /Register Cow/ },
  { page: '/payments', open: 'Record Remittance', title: /Remittance/ },
  { page: '/supply', open: 'Log Daily Supply Dispatch', title: /Supply Dispatch/ },
  { page: '/expenses', open: 'Add Expense', title: /Add Expense/ },
  { page: '/store', open: 'Add Product', title: /Add Product/ },
  { page: '/store', open: 'Record Sale', title: /Record Sale/ },
]

const MIN_FIELD_WIDTH = 110 // px: narrower than this and a date or amount is hard to read or tap

for (const m of MODALS) {
  test(`${m.page} "${m.open}" dialog fits and is usable`, async ({ page, viewport }) => {
    await seed(page, 'light')
    await page.goto(m.page)
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: m.open }).first().click()

    const dialog = page.locator('.sheet-mobile')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText(m.title)
    // The sheet slides up when it opens; measure it only once it has stopped moving.
    await dialog.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)))

    const vw = viewport!.width
    const vh = viewport!.height
    const box = (await dialog.boundingBox())!
    expect(box.x, 'dialog starts inside the screen').toBeGreaterThanOrEqual(-1)
    expect(box.x + box.width, 'dialog ends inside the screen').toBeLessThanOrEqual(vw + 1)
    expect(box.y + box.height, 'dialog bottom inside the screen').toBeLessThanOrEqual(vh + 1)

    const sideScroll = await dialog.evaluate(el => el.scrollWidth - el.clientWidth)
    expect(sideScroll, 'dialog scrolls sideways').toBeLessThanOrEqual(0)

    // No field squeezed too narrow.
    const narrow = await dialog.evaluate((el, min) => {
      const bad: string[] = []
      el.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select, textarea').forEach(f => {
        const w = f.getBoundingClientRect().width
        if (w > 0 && w < min) bad.push(`${f.tagName.toLowerCase()}[type=${(f as HTMLInputElement).type}] ${Math.round(w)}px`)
      })
      return bad
    }, MIN_FIELD_WIDTH)
    expect.soft(narrow, `fields narrower than ${MIN_FIELD_WIDTH}px`).toEqual([])

    // The save button can always be reached.
    const submit = dialog.locator('button[type=submit]').first()
    await submit.scrollIntoViewIfNeeded()
    await expect(submit).toBeInViewport()

    // Closing the dialog gives the page its scroll back.
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
  })
}
