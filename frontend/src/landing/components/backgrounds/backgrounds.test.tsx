import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from '@testing-library/react'
import { Aurora } from './Aurora'
import { DotMatrix } from './DotMatrix'
import { Grain } from './Grain'

vi.mock('../../hooks/useDeviceTier', () => ({ useDeviceTier: () => 'mid' }))

beforeEach(() => {
  // jsdom has no IntersectionObserver; useInView falls back to "visible".
  vi.stubGlobal('IntersectionObserver', undefined)
})

describe('backgrounds', () => {
  it('Aurora is decorative and follows the detected tier', () => {
    const { container } = render(<Aurora />)
    const el = container.firstElementChild as HTMLElement
    expect(el).toHaveAttribute('aria-hidden', 'true')
    expect(el).toHaveAttribute('data-tier', 'mid')
    expect(el).toHaveAttribute('data-paused', 'false')
  })

  it('Aurora tier prop overrides detection', () => {
    const { container } = render(<Aurora tier="low" />)
    expect(container.firstElementChild).toHaveAttribute('data-tier', 'low')
  })

  it('DotMatrix passes gap and size as CSS variables', () => {
    const { container } = render(<DotMatrix gap={32} size={2} />)
    const el = container.firstElementChild as HTMLElement
    expect(el.style.getPropertyValue('--rv-dot-gap')).toBe('32px')
    expect(el.style.getPropertyValue('--rv-dot-size')).toBe('2px')
    expect(el).toHaveAttribute('aria-hidden', 'true')
  })

  it('Grain is decorative and accepts an opacity override', () => {
    const { container } = render(<Grain opacity={0.1} />)
    const el = container.firstElementChild as HTMLElement
    expect(el).toHaveAttribute('aria-hidden', 'true')
    expect(el.style.getPropertyValue('--rv-grain-opacity')).toBe('0.1')
  })
})
