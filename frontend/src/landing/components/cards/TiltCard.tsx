import React from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { cn } from '../../lib/cn'
import { SPRING_SOFT } from '../../lib/motionPresets'
import { useDeviceTier, type DeviceTier } from '../../hooks/useDeviceTier'
import { GlassCard } from './GlassCard'

export interface TiltCardProps {
  className?: string
  children?: React.ReactNode
  /** Largest tilt in degrees. Keep it small; 6 to 10 reads as premium, more looks gimmicky. */
  maxTilt?: number
  tier?: DeviceTier
}

/** Glass card that leans towards the mouse in 3D. "high" tier only; other tiers get a plain GlassCard. */
export const TiltCard: React.FC<TiltCardProps> = ({ className, children, maxTilt = 8, tier }) => {
  const detected = useDeviceTier()
  const current = tier ?? detected

  const x = useMotionValue(0) // -0.5 (left) to 0.5 (right)
  const y = useMotionValue(0) // -0.5 (top) to 0.5 (bottom)
  const sx = useSpring(x, SPRING_SOFT)
  const sy = useSpring(y, SPRING_SOFT)
  const rotateY = useTransform(sx, [-0.5, 0.5], [-maxTilt, maxTilt])
  const rotateX = useTransform(sy, [-0.5, 0.5], [maxTilt, -maxTilt])

  if (current !== 'high') return <GlassCard tier={current} className={className}>{children}</GlassCard>

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return
    const r = e.currentTarget.getBoundingClientRect()
    x.set((e.clientX - r.left) / r.width - 0.5)
    y.set((e.clientY - r.top) / r.height - 0.5)
  }
  const onLeave = () => {
    x.set(0)
    y.set(0)
  }

  return (
    <motion.div
      data-tier="high"
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      className={cn('rv-glass-card rv-tilt glass rounded-3xl p-6', className)}
    >
      {children}
    </motion.div>
  )
}

export default TiltCard
