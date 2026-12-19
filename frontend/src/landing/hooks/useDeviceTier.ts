import { useSyncExternalStore } from 'react'

export type DeviceTier = 'high' | 'mid' | 'low'

export interface DeviceSignals {
  reducedMotion: boolean
  /** Primary pointer can hover (a mouse or trackpad, not a finger). */
  canHover: boolean
  /** navigator.hardwareConcurrency, undefined when the browser hides it. */
  cores?: number
  /** navigator.deviceMemory in GB (Chromium only), undefined elsewhere. */
  memoryGb?: number
  /** Data Saver / save-data client hint. */
  saveData: boolean
}

/**
 * Pure decision rule, kept separate from the hook so it is easy to test.
 *
 *  low  : reduced motion, Data Saver, or clearly weak hardware -> static / CSS-only
 *  mid  : touch-first devices and mid-range hardware -> light effects, no cursor effects
 *  high : hover-capable desktop with enough cores and memory -> full effects
 *
 * Cursor effects (tilt, magnetic, spotlight) should run on "high" only.
 */
export function computeDeviceTier(s: DeviceSignals): DeviceTier {
  if (s.reducedMotion || s.saveData) return 'low'
  if ((s.memoryGb !== undefined && s.memoryGb <= 2) || (s.cores !== undefined && s.cores <= 2)) return 'low'
  if (!s.canHover) return 'mid'
  if ((s.memoryGb !== undefined && s.memoryGb <= 4) || (s.cores !== undefined && s.cores <= 4)) return 'mid'
  return 'high'
}

type NavigatorWithHints = Navigator & {
  deviceMemory?: number
  connection?: { saveData?: boolean }
}

export function readDeviceSignals(): DeviceSignals {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return { reducedMotion: true, canHover: false, saveData: false }
  }
  const nav = navigator as NavigatorWithHints
  return {
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    canHover: window.matchMedia('(hover: hover)').matches,
    cores: nav.hardwareConcurrency || undefined,
    memoryGb: nav.deviceMemory,
    saveData: !!nav.connection?.saveData,
  }
}

const QUERIES = ['(prefers-reduced-motion: reduce)', '(hover: hover)']

const subscribe = (onChange: () => void) => {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const lists = QUERIES.map(q => window.matchMedia(q))
  lists.forEach(mq => mq.addEventListener('change', onChange))
  return () => lists.forEach(mq => mq.removeEventListener('change', onChange))
}

// A string snapshot is stable between renders, which useSyncExternalStore requires.
const getSnapshot = (): DeviceTier => computeDeviceTier(readDeviceSignals())

/**
 * "high" | "mid" | "low". Every heavy landing component reads this once and
 * falls back to a static or CSS-only version below "high".
 */
export function useDeviceTier(): DeviceTier {
  // Server / prerender renders the lowest tier, so the static HTML is the safe version.
  return useSyncExternalStore(subscribe, getSnapshot, () => 'low' as DeviceTier)
}
