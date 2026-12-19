import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Marquee } from './Marquee'

const state = vi.hoisted(() => ({ reduced: false }))
vi.mock('../../hooks/useReducedMotion', () => ({ useReducedMotion: () => state.reduced }))

const items = ['Alpha', 'Beta', 'Gamma']

beforeEach(() => {
  state.reduced = false
  vi.stubGlobal('IntersectionObserver', undefined)
})

describe('Marquee', () => {
  it('renders the row twice and hides the copy from assistive tech', () => {
    const { container } = render(<Marquee items={items} label="Our buyers" />)
    expect(screen.getAllByText('Alpha')).toHaveLength(2)
    expect(screen.getByRole('list', { name: 'Our buyers' })).toBeInTheDocument()
    expect(container.querySelectorAll('ul[aria-hidden="true"]')).toHaveLength(1)
  })

  it('reduced motion renders one static row with no copy', () => {
    state.reduced = true
    const { container } = render(<Marquee items={items} label="Our buyers" />)
    expect(screen.getAllByText('Alpha')).toHaveLength(1)
    expect(container.querySelector('.rv-marquee__track')).toBeNull()
  })

  it('passes duration, gap and direction to CSS', () => {
    const { container } = render(<Marquee items={items} label="x" duration={20} gap={3} direction="right" />)
    const root = container.firstElementChild as HTMLElement
    expect(root.style.getPropertyValue('--rv-marquee-duration')).toBe('20s')
    expect(root.style.getPropertyValue('--rv-marquee-gap')).toBe('3rem')
    expect(root).toHaveAttribute('data-direction', 'right')
  })
})
