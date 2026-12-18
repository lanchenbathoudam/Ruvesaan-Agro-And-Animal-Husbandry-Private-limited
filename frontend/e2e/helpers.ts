import type { Page } from '@playwright/test'

export interface OverflowHit {
  selector: string
  left: number
  right: number
  viewport: number
}

/**
 * Page-level horizontal scroll, plus any visible element whose box sticks out
 * past the screen edge. Elements inside a scroll box (overflow-x: auto/scroll)
 * and decorative background blobs are ignored, because those are meant to
 * extend past the edge.
 */
export async function findOverflow(page: Page): Promise<{ pageOverflow: number; hits: OverflowHit[] }> {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth
    const pageOverflow = document.documentElement.scrollWidth - vw

    const describe = (el: Element) => {
      const id = el.id ? `#${el.id}` : ''
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''
      const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24)
      return `${el.tagName.toLowerCase()}${id}${cls ? '.' + cls : ''}${text ? ` "${text}"` : ''}`
    }

    const insideScrollBox = (el: Element) => {
      let p = el.parentElement
      while (p && p !== document.body) {
        const cs = getComputedStyle(p)
        if (['auto', 'scroll'].includes(cs.overflowX)) return true
        p = p.parentElement
      }
      return false
    }

    const skip = (el: Element) =>
      el.closest('.liquid-blob, .landing-aurora, .weather-cloud, .weather-sky, [aria-hidden="true"], svg, .recharts-wrapper') !== null

    const hits: OverflowHit[] = []
    document.querySelectorAll('body *').forEach(el => {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.display === 'none') return
      // The closed mobile drawer is parked off screen on purpose.
      const aside = el.closest('aside')
      if (aside && aside.getBoundingClientRect().right <= 1) return
      if (skip(el) || insideScrollBox(el)) return
      if (r.right > vw + 1 || r.left < -1) {
        hits.push({ selector: describe(el), left: Math.round(r.left), right: Math.round(r.right), viewport: vw })
      }
    })
    return { pageOverflow, hits: hits.slice(0, 8) }
  })
}
