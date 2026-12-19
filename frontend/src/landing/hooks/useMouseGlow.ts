import { useEffect, type RefObject } from 'react'

/**
 * Tracks the mouse over an element and writes its position into two CSS variables, --mx and --my
 * (in px, relative to the element). CSS draws the glow; React never re-renders. It also sets
 * data-glow-active="true" while the mouse is over the element so CSS can fade the glow in and out.
 * Touch input is ignored. Returns a function that removes the listeners.
 */
export function attachMouseGlow(el: HTMLElement): () => void {
  const move = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${e.clientX - r.left}px`)
    el.style.setProperty('--my', `${e.clientY - r.top}px`)
    el.dataset.glowActive = 'true'
  }
  const leave = () => {
    el.dataset.glowActive = 'false'
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerleave', leave)
  return () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerleave', leave)
    delete el.dataset.glowActive
  }
}

/** Attach the mouse-glow tracking to the element in `ref` while `enabled` is true (use the "high" tier). */
export function useMouseGlow(ref: RefObject<HTMLElement | null>, enabled: boolean): void {
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    return attachMouseGlow(el)
  }, [ref, enabled])
}
