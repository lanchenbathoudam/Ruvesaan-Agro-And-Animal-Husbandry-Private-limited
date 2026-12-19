import React from 'react'
import { cn } from '../../lib/cn'
import { useInView } from '../../hooks/useInView'
import { useDeviceTier, type DeviceTier } from '../../hooks/useDeviceTier'
import './backgrounds.css'

export interface AuroraProps {
  className?: string
  /** Force a tier. Used by /lab to preview the degraded versions; leave unset on real pages. */
  tier?: DeviceTier
}

/**
 * Soft green and gold light behind the page. Fills its nearest positioned parent.
 * high: three drifting blobs. mid: two. low or reduced motion: a still gradient.
 * Drift pauses while the element is off-screen.
 */
export const Aurora: React.FC<AuroraProps> = ({ className, tier }) => {
  const detected = useDeviceTier()
  const [ref, inView] = useInView<HTMLDivElement>()
  const current = tier ?? detected

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-tier={current}
      data-paused={!inView}
      className={cn('rv-bg-layer rv-aurora', className)}
    >
      <span className="rv-aurora__blob rv-aurora__blob--green" />
      <span className="rv-aurora__blob rv-aurora__blob--gold" />
      <span className="rv-aurora__blob rv-aurora__blob--deep" />
    </div>
  )
}

export default Aurora
