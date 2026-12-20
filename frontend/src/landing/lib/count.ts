// Small pure helpers for number counters, kept apart from the component so they are easy to test.

/** Ease-out cubic: quick start, gentle landing. Exported for tests. */
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3)

export function formatCount(n: number, decimals: number, locale: string, prefix = '', suffix = '', grouping = true): string {
  const body = new Intl.NumberFormat(locale, {
    useGrouping: grouping,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n)
  return `${prefix}${body}${suffix}`
}
