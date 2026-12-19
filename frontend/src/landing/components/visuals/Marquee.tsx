import React from 'react'
import { cn } from '../../lib/cn'
import { useInView } from '../../hooks/useInView'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import './marquee.css'

export interface MarqueeProps {
  /** Logos, names or badges. Pass enough that one row is wider than the screen. */
  items: React.ReactNode[]
  /** Seconds for one full loop. Higher is slower. */
  duration?: number
  direction?: 'left' | 'right'
  pauseOnHover?: boolean
  /** Gap between items, in rem. */
  gap?: number
  className?: string
  /** Accessible name for the list, e.g. "Our buyers". */
  label: string
}

/**
 * Endless horizontal strip. The row is rendered twice and slid by exactly half its width, so the loop is
 * seamless. The copy is aria-hidden. Pauses while off-screen and on hover (mouse devices only).
 * With reduced motion it becomes a plain wrapped row with no copy.
 */
export const Marquee: React.FC<MarqueeProps> = ({
  items,
  duration = 30,
  direction = 'left',
  pauseOnHover = true,
  gap = 2,
  className,
  label,
}) => {
  const reduced = useReducedMotion()
  const [ref, inView] = useInView<HTMLDivElement>()
  const style = { '--rv-marquee-duration': `${duration}s`, '--rv-marquee-gap': `${gap}rem` } as React.CSSProperties

  if (reduced) {
    return (
      <div className={cn('rv-marquee rv-marquee--static', className)} style={style}>
        <ul aria-label={label} className="rv-marquee__group">
          {items.map((item, i) => <li key={i}>{item}</li>)}
        </ul>
      </div>
    )
  }

  return (
    <div
      ref={ref}
      data-direction={direction}
      data-paused={!inView}
      data-pause-hover={pauseOnHover}
      className={cn('rv-marquee', className)}
      style={style}
    >
      <div className="rv-marquee__track">
        <ul aria-label={label} className="rv-marquee__group">
          {items.map((item, i) => <li key={i}>{item}</li>)}
        </ul>
        <ul aria-hidden="true" className="rv-marquee__group">
          {items.map((item, i) => <li key={i}>{item}</li>)}
        </ul>
      </div>
    </div>
  )
}

export default Marquee
