import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { CountUp } from './CountUp'
import { formatCount, easeOutCubic } from '../../lib/count'

const state = vi.hoisted(() => ({ reduced: false, frame: null as null | ((t: number, d: number) => void), unsubscribed: false }))
vi.mock('../../hooks/useReducedMotion', () => ({ useReducedMotion: () => state.reduced }))
vi.mock('../../lib/raf', () => ({
  subscribeFrame: (cb: (t: number, d: number) => void) => {
    state.frame = cb
    return () => { state.unsubscribed = true }
  },
}))

beforeEach(() => {
  state.reduced = false
  state.frame = null
  state.unsubscribed = false
  // No IntersectionObserver in jsdom: useInView treats the element as visible.
  vi.stubGlobal('IntersectionObserver', undefined)
})

describe('formatCount', () => {
  it('groups digits the Indian way and adds prefix, suffix and decimals', () => {
    expect(formatCount(125000, 0, 'en-IN')).toBe('1,25,000')
    expect(formatCount(48.5, 1, 'en-US', '', ' L')).toBe('48.5 L')
    expect(formatCount(12, 0, 'en-IN', '+')).toBe('+12')
  })
  it('easeOutCubic is clamped and monotonic', () => {
    expect(easeOutCubic(-1)).toBe(0)
    expect(easeOutCubic(2)).toBe(1)
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5)
  })
})

describe('CountUp', () => {
  it('shows only the final number with reduced motion', () => {
    state.reduced = true
    render(<CountUp value={1500} />)
    expect(screen.getByText('1,500')).toBeInTheDocument()
    expect(state.frame).toBeNull()
  })

  it('counts from 0, reads the final value to screen readers, and lands exactly on the value', () => {
    const { container } = render(<CountUp value={1500} duration={2} />)
    expect(container.querySelector('.sr-only')).toHaveTextContent('1,500')
    const shown = container.querySelector('span[aria-hidden="true"]:not(.invisible)') as HTMLElement
    expect(shown).toHaveTextContent('0')
    act(() => state.frame?.(0, 1000)) // 1 s of a 2 s count
    const mid = Number(shown.textContent!.replace(/,/g, ''))
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1500)
    act(() => state.frame?.(0, 1500)) // past the end
    expect(shown).toHaveTextContent('1,500')
    expect(state.unsubscribed).toBe(true)
  })
})
