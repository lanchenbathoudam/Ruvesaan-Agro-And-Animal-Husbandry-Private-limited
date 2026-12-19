import React from 'react'
import { cn } from '../../lib/cn'
import { useDeviceTier, type DeviceTier } from '../../hooks/useDeviceTier'
import './cards.css'

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Use the denser glass fill. */
  strong?: boolean
  /** Force a tier. Used by /lab to preview the degraded versions; leave unset on real pages. */
  tier?: DeviceTier
}

/**
 * The standard frosted card. Uses the global .glass styles, then lightens the blur on mid-tier
 * devices and removes it on low-tier ones, so stacked cards stay smooth on a farm phone.
 */
export const GlassCard = React.forwardRef<HTMLDivElement, GlassCardProps>(function GlassCard(
  { strong = false, tier, className, children, ...rest },
  ref,
) {
  const detected = useDeviceTier()
  return (
    <div
      ref={ref}
      data-tier={tier ?? detected}
      className={cn('rv-glass-card rounded-3xl p-6', strong ? 'glass-strong' : 'glass', className)}
      {...rest}
    >
      {children}
    </div>
  )
})

export default GlassCard
