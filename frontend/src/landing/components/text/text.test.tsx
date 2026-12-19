import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ScrollReveal } from './ScrollReveal'
import { SplitText } from './SplitText'
import { ScrollProgress } from '../visuals/ScrollProgress'

const reducedMock = vi.hoisted(() => ({ value: false }))
vi.mock('../../hooks/useReducedMotion', () => ({ useReducedMotion: () => reducedMock.value }))

beforeEach(() => {
  // jsdom has no IntersectionObserver; motion's whileInView needs one.
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})

describe('reduced motion', () => {
  beforeEach(() => { reducedMock.value = true })

  it('ScrollReveal renders children visibly with no hidden style', () => {
    render(<ScrollReveal><p>Hello herd</p></ScrollReveal>)
    const el = screen.getByText('Hello herd')
    expect(el).toBeVisible()
    expect(el.parentElement?.getAttribute('style') ?? '').not.toContain('opacity')
  })

  it('SplitText renders the plain heading text', () => {
    render(<SplitText as="h1" text="Pure. Fresh. Natural." />)
    expect(screen.getByRole('heading', { level: 1, name: 'Pure. Fresh. Natural.' })).toBeInTheDocument()
  })
})

describe('animated', () => {
  beforeEach(() => { reducedMock.value = false })

  it('SplitText exposes the full sentence once and hides the split words from assistive tech', () => {
    const { container } = render(<SplitText as="h2" text="Milk you can trust" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Milk you can trust' })).toBeInTheDocument()
    const hidden = container.querySelector('[aria-hidden="true"]') as HTMLElement
    expect(hidden.children).toHaveLength(4)
  })

  it('ScrollReveal starts hidden until it is in view', () => {
    render(<ScrollReveal><p>Reveal me</p></ScrollReveal>)
    expect(screen.getByText('Reveal me').parentElement?.getAttribute('style')).toContain('opacity: 0')
  })

  it('ScrollProgress is decorative', () => {
    const { container } = render(<ScrollProgress />)
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })
})
