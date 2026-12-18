import { useSyncExternalStore } from 'react'

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    cb => {
      const mql = window.matchMedia(query)
      mql.addEventListener('change', cb)
      return () => mql.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** True on touch-first devices (phones, tablets). */
export const useIsCoarsePointer = () => useMediaQuery('(pointer: coarse)')

/** Chart sizing that adapts to narrow screens. */
export function useChartAxis() {
  const narrow = useMediaQuery('(max-width: 479px)')
  return {
    narrow,
    tickFont: narrow ? 10 : 11,
    yWidth: narrow ? 38 : 48,
    minTickGap: narrow ? 36 : 24,
    margin: { top: 10, right: narrow ? 6 : 12, left: 0, bottom: 0 },
  }
}
