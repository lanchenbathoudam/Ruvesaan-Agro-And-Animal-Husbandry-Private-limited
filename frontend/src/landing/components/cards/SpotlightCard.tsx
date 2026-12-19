import React from 'react'
import { cn } from '../../lib/cn'
import { useDeviceTier, type DeviceTier } from '../../hooks/useDeviceTier'
import { useMouseGlow } from '../../hooks/useMouseGlow'
import { GlassCard } from './GlassCard'

export interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  tier?: DeviceTier
}

/** Glass card with a gold glow under the mouse. The glow only exists on the "high" tier; others get a plain GlassCard. */
export const SpotlightCard: React.FC<SpotlightCardProps> = ({ tier, className, children, ...rest }) => {
  const detected = useDeviceTier()
  const current = tier ?? detected
  const ref = React.useRef<HTMLDivElement>(null)
  const enabled = current === 'high'
  useMouseGlow(ref, enabled)

  return (
    <GlassCard ref={ref} tier={current} className={cn(enabled && 'rv-spotlight', className)} {...rest}>
      <div className="relative z-[2]">{children}</div>
    </GlassCard>
  )
}

export default SpotlightCard
