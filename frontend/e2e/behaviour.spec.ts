import { test, expect } from '@playwright/test'
import { seed } from './fixtures/mockApi'

// Phase 3 "done when" checks: modals, keyboard, manifest, inputs, charts, focus.

test.describe('Phase 3 behaviour', () => {
  test('3.4 modal is an accessible dialog: name, Escape, focus trap, focus restore', async ({ page }) => {
    await seed(page, 'light')
    await page.goto('/cows')
    await page.waitForLoadState('networkidle')
    const opener = page.getByRole('button', { name: 'Register New Cow' }).first()
    await opener.focus()
    await opener.click()

    const dialog = page.getByRole('dialog', { name: /Register Cow/ })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    await expect(dialog).toBeFocused()

    // Tab never leaves the dialog, in either direction
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true)
    }
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Shift+Tab')
      expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true)
    }

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(opener).toBeFocused()
  })

  test('3.3 modal locks page scroll and releases it on close', async ({ page }) => {
    await seed(page, 'light')
    await page.goto('/cows')
    await page.waitForLoadState('networkidle')
    const body = () => page.evaluate(() => document.body.style.overflow)
    expect(await body()).not.toBe('hidden')
    await page.getByRole('button', { name: 'Register New Cow' }).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(await body()).toBe('hidden')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    expect(await body()).not.toBe('hidden')
  })

  test('3.5 manifest allows rotation and theme-color follows light/dark', async ({ page, request, baseURL }) => {
    const res = await request.get(`${baseURL}/manifest.webmanifest`)
    const manifest = await res.json()
    expect(manifest.orientation).toBe('any')
    // Installed staff app opens the dashboard, not the public landing page.
    expect(manifest.start_url).toBe('/dashboard')
    expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)

    await seed(page, 'light')
    await page.goto('/dashboard')
    const medias = await page.locator('meta[name="theme-color"]').evaluateAll(els => els.map(e => e.getAttribute('media')))
    expect(medias).toEqual(expect.arrayContaining(['(prefers-color-scheme: light)', '(prefers-color-scheme: dark)']))
  })

  test('3.1 viewport tag resizes content when the keyboard opens', async ({ page }) => {
    await seed(page, 'light')
    await page.goto('/assistant')
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /interactive-widget=resizes-content/)
  })

  test('3.1 assistant input stays on screen when the keyboard shrinks the viewport', async ({ page, viewport }) => {
    test.skip((viewport?.width ?? 0) >= 1024, 'phones and small tablets')
    await seed(page, 'light')
    await page.goto('/assistant')
    await page.waitForLoadState('networkidle')
    const input = page.getByLabel('Ask the farm assistant')
    await expect(input).toBeVisible()
    await input.click() // tapping the field is what opens the keyboard (and hides the nav / header)
    // Simulate an on-screen keyboard: the visible height drops to ~300px
    const kbHeight = Math.min(300, viewport!.height)
    await page.setViewportSize({ width: viewport!.width, height: kbHeight })
    await page.waitForTimeout(300)
    const box = (await input.boundingBox())!
    expect(box.y, 'input top on screen').toBeGreaterThanOrEqual(0)
    expect(box.y + box.height, 'input bottom on screen').toBeLessThanOrEqual(kbHeight + 1)
    const pageScrolls = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
    expect(pageScrolls, 'page itself should not scroll').toBeLessThanOrEqual(1)
  })

  test('3.2 Enter sends on desktop, adds a new line on touch devices', async ({ page }) => {
    await seed(page, 'light')
    await page.goto('/assistant')
    await page.waitForLoadState('networkidle')
    const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
    const input = page.getByLabel('Ask the farm assistant')
    await input.click()
    await input.pressSequentially('hello')
    await page.keyboard.press('Enter')
    if (coarse) {
      await input.pressSequentially('world')
      await expect(input).toHaveValue('hello\nworld')
    } else {
      await expect(input).toHaveValue('')
      await expect(page.locator('main')).toContainText('hello')
    }
  })

  test('3.6 every numeric field asks for a numeric keyboard', async ({ page }) => {
    await seed(page, 'light')
    for (const path of ['/milk-entry', '/records', '/payments', '/store', '/supply', '/expenses']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const bad = await page.evaluate(() =>
        Array.from(document.querySelectorAll('input[type="number"]'))
          .filter(i => !i.getAttribute('inputmode'))
          .map(i => i.outerHTML.slice(0, 80)))
      expect(bad, `${path} number inputs without inputmode`).toEqual([])
    }
    await page.goto('/expenses')
    await page.getByRole('button', { name: 'Add Expense' }).first().click()
    const amount = page.getByRole('dialog').locator('input[type="number"]').first()
    await expect(amount).toHaveAttribute('inputmode', 'decimal')
  })

  test('3.7 chart axis labels never overlap or get clipped', async ({ page }) => {
    await seed(page, 'light')
    for (const path of ['/dashboard', '/analytics', '/expenses/ai']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      await page.waitForSelector('.recharts-xAxis', { timeout: 10000 })
      await page.waitForTimeout(1200) // let chart animation settle
      const result = await page.evaluate(() => {
        const problems: string[] = []
        document.querySelectorAll('.recharts-wrapper').forEach((wrap, w) => {
          const wr = wrap.getBoundingClientRect()
          const x = Array.from(wrap.querySelectorAll('.recharts-xAxis .recharts-cartesian-axis-tick-value'))
            .map(t => t.getBoundingClientRect()).sort((a, b) => a.left - b.left)
          for (let i = 1; i < x.length; i++) {
            if (x[i].left < x[i - 1].right - 0.5) problems.push(`chart ${w}: x labels overlap at ${Math.round(x[i].left)}px`)
          }
          wrap.querySelectorAll('.recharts-yAxis .recharts-cartesian-axis-tick-value').forEach(t => {
            if (t.getBoundingClientRect().left < wr.left - 0.5) problems.push(`chart ${w}: y label clipped on the left`)
          })
        })
        return problems
      })
      expect(result, path).toEqual([])
    }
  })

  test('3.8 keyboard focus is visible on buttons and links', async ({ page }) => {
    await seed(page, 'light')
    await page.goto('/dashboard')
    await page.waitForLoadState('networkidle')
    let checked = 0
    for (let i = 0; i < 25 && checked < 3; i++) {
      await page.keyboard.press('Tab')
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement
        const cs = getComputedStyle(el)
        return { tag: el.tagName, outline: cs.outlineStyle, width: parseFloat(cs.outlineWidth) }
      })
      if (info.tag === 'A' || info.tag === 'BUTTON') {
        expect(info.outline, 'focused control has an outline').not.toBe('none')
        expect(info.width).toBeGreaterThan(0)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(0)
  })
})
