import { useSyncExternalStore } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

const subscribe = (onChange: () => void) => {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mq = window.matchMedia(QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

const getSnapshot = () => (typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(QUERY).matches)

/** True when the visitor asked the OS for less motion. Updates live. */
export function useReducedMotion(): boolean {
  // Server / prerender: assume reduced, so the static page never depends on animation.
  return useSyncExternalStore(subscribe, getSnapshot, () => true)
}
