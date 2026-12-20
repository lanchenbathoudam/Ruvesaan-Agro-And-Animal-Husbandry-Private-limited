import React from 'react'
import { cn } from '../../lib/cn'
import { subscribeFrame } from '../../lib/raf'
import { easeOutCubic, formatCount } from '../../lib/count'
import { useInView } from '../../hooks/useInView'
import { useReducedMotion } from '../../hooks/useReducedMotion'

export interface CountUpProps {
  /** Final number. */
  value: number
  /** Seconds the count takes. */
  duration?: number
  /** Digits after the decimal point. */
  decimals?: number
  prefix?: string
  suffix?: string
  /** Number format locale. en-IN groups digits as 1,00,000. */
  locale?: string
  /** Show thousands separators. Default true. */
  grouping?: boolean
  className?: string
}

/**
 * Number that counts up from 0 when it scrolls into view. Runs on the shared rAF loop and writes
 * straight to the DOM, so it never re-renders. Screen readers read the final value once. The final
 * number is also laid out invisibly, so the width never changes while counting.
 * With reduced motion it just shows the final number.
 */
export const CountUp: React.FC<CountUpProps> = ({
  value,
  duration = 1.6,
  decimals = 0,
  prefix = '',
  suffix = '',
  locale = 'en-IN',
  grouping = true,
  className,
}) => {
  const reduced = useReducedMotion()
  const [viewRef, inView] = useInView<HTMLSpanElement>({ once: true, threshold: 0.3 })
  const shown = React.useRef<HTMLSpanElement>(null)
  const final = formatCount(value, decimals, locale, prefix, suffix, grouping)

  React.useEffect(() => {
    const el = shown.current
    if (reduced || !inView || !el) return
    let elapsed = 0
    const unsubscribe = subscribeFrame((_time, delta) => {
      elapsed += delta / 1000
      const t = duration > 0 ? elapsed / duration : 1
      el.textContent = formatCount(value * easeOutCubic(t), decimals, locale, prefix, suffix, grouping)
      if (t >= 1) {
        el.textContent = final
        unsubscribe()
      }
    })
    return unsubscribe
  }, [reduced, inView, value, duration, decimals, locale, prefix, suffix, grouping, final])

  if (reduced) return <span className={cn('tabular-nums', className)}>{final}</span>

  return (
    <span ref={viewRef} className={cn('inline-grid tabular-nums', className)}>
      <span className="sr-only">{final}</span>
      <span aria-hidden="true" className="invisible col-start-1 row-start-1">{final}</span>
      <span aria-hidden="true" ref={shown} className="col-start-1 row-start-1">
        {formatCount(0, decimals, locale, prefix, suffix, grouping)}
      </span>
    </span>
  )
}

export default CountUp
