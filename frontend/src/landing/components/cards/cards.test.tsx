import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { attachMouseGlow } from '../../hooks/useMouseGlow'
import { CursorGlow, GlassCard, SpotlightCard, TiltCard } from './index'

const move = (el: Element, clientX: number, clientY: number, pointerType?: string) => {
  const ev = new MouseEvent('pointermove', { clientX, clientY, bubbles: true })
  if (pointerType) Object.defineProperty(ev, 'pointerType', { value: pointerType })
  el.dispatchEvent(ev)
}

describe('attachMouseGlow', () => {
  it('writes the pointer position and active flag, and stops on cleanup', () => {
    const el = document.createElement('div')
    document.body.appendChild(el)
    el.getBoundingClientRect = () => ({ left: 10, top: 20, width: 100, height: 100 }) as DOMRect
    const detach = attachMouseGlow(el)
    move(el, 60, 80)
    expect(el.style.getPropertyValue('--mx')).toBe('50px')
    expect(el.style.getPropertyValue('--my')).toBe('60px')
    expect(el.dataset.glowActive).toBe('true')
    el.dispatchEvent(new MouseEvent('pointerleave'))
    expect(el.dataset.glowActive).toBe('false')
    detach()
    move(el, 70, 90)
    expect(el.style.getPropertyValue('--mx')).toBe('50px')
  })

  it('ignores touch', () => {
    const el = document.createElement('div')
    attachMouseGlow(el)
    move(el, 5, 5, 'touch')
    expect(el.dataset.glowActive).toBeUndefined()
  })
})

describe('cards', () => {
  it('GlassCard carries its tier for CSS and uses glass or glass-strong', () => {
    const { rerender } = render(<GlassCard tier="low" data-testid="c">x</GlassCard>)
    expect(screen.getByTestId('c')).toHaveAttribute('data-tier', 'low')
    expect(screen.getByTestId('c')).toHaveClass('glass')
    rerender(<GlassCard tier="mid" strong data-testid="c">x</GlassCard>)
    expect(screen.getByTestId('c')).toHaveClass('glass-strong')
  })

  it('SpotlightCard tracks the mouse on high tier only', () => {
    const { rerender } = render(<SpotlightCard tier="high" data-testid="s">hi</SpotlightCard>)
    move(screen.getByTestId('s'), 5, 5)
    expect(screen.getByTestId('s')).toHaveClass('rv-spotlight')
    expect(screen.getByTestId('s').dataset.glowActive).toBe('true')
    rerender(<SpotlightCard tier="mid" data-testid="s2">hi</SpotlightCard>)
    expect(screen.getByTestId('s2')).not.toHaveClass('rv-spotlight')
  })

  it('TiltCard falls back to a plain GlassCard below high', () => {
    const { container } = render(<TiltCard tier="mid">content</TiltCard>)
    expect(container.firstElementChild).not.toHaveClass('rv-tilt')
    expect(container.firstElementChild).toHaveAttribute('data-tier', 'mid')
  })

  it('TiltCard renders the 3D version on high', () => {
    const { container } = render(<TiltCard tier="high">content</TiltCard>)
    expect(container.firstElementChild).toHaveClass('rv-tilt')
  })

  it('CursorGlow tracks its parent on high and renders nothing otherwise', () => {
    const { container, rerender } = render(<div data-testid="p"><CursorGlow tier="high" /></div>)
    expect(container.querySelector('.rv-cursor-glow')).toHaveAttribute('aria-hidden', 'true')
    move(screen.getByTestId('p'), 1, 1)
    expect(screen.getByTestId('p').dataset.glowActive).toBe('true')
    rerender(<div data-testid="p"><CursorGlow tier="low" /></div>)
    expect(container.querySelector('.rv-cursor-glow')).toBeNull()
  })
})
