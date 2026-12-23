import { useEffect } from 'react'

/** App-wide magnetic buttons and velocity tilt, using one delegated listener. */
export function useMicroMotion() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover)').matches) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let magnet: HTMLElement | null = null
    let card: HTMLElement | null = null
    let lastX = 0
    let lastT = 0
    const reset = () => {
      if (magnet) magnet.style.translate = ''
      if (card) card.style.rotate = ''
      magnet = card = null
    }
    const onMove = (e: PointerEvent) => {
      const target = e.target as Element
      const m = target.closest<HTMLElement>('button.glass-pill, [data-magnetic]')
      const c = target.closest<HTMLElement>('.lg-track:not(button)')
      if (m !== magnet || c !== card) reset()
      magnet = m
      card = c
      if (m) {
        const r = m.getBoundingClientRect()
        m.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.2}px ${(e.clientY - r.top - r.height / 2) * 0.2}px`
      }
      const speed = (e.clientX - lastX) / Math.max(e.timeStamp - lastT, 1)
      lastX = e.clientX
      lastT = e.timeStamp
      if (c) c.style.rotate = `${Math.max(-1.2, Math.min(1.2, speed * 0.6))}deg`
    }
    let idle = 0
    const listener = (e: PointerEvent) => {
      onMove(e)
      window.clearTimeout(idle)
      idle = window.setTimeout(() => { if (card) card.style.rotate = '' }, 90)
    }
    window.addEventListener('pointermove', listener, { passive: true })
    document.addEventListener('pointerleave', reset)
    return () => {
      window.clearTimeout(idle)
      reset()
      window.removeEventListener('pointermove', listener)
      document.removeEventListener('pointerleave', reset)
    }
  }, [])
}
