import React from 'react'
import { cn } from '../../lib/cn'
import { useDeviceTier, type DeviceTier } from '../../hooks/useDeviceTier'
import { attachMouseGlow } from '../../hooks/useMouseGlow'
import './cards.css'

export interface CursorGlowProps {
  className?: string
  tier?: DeviceTier
}

/**
 * Soft green light that follows the mouse across the section it sits in. Place it as a child of a
 * `relative` element; it tracks that parent. "high" tier only, so touch devices render nothing.
 */
export const CursorGlow: React.FC<CursorGlowProps> = ({ className, tier }) => {
  const detected = useDeviceTier()
  const enabled = (tier ?? detected) === 'high'
  const ref = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const parent = ref.current?.parentElement
    if (!enabled || !parent) return
    return attachMouseGlow(parent)
  }, [enabled])

  if (!enabled) return null
  return <div ref={ref} aria-hidden="true" className={cn('rv-cursor-glow', className)} />
}

export default CursorGlow
