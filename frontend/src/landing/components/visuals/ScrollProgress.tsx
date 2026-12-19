import React from 'react'
import { motion, useScroll, useSpring } from 'motion/react'
import { cn } from '../../lib/cn'
import { SPRING_SOFT } from '../../lib/motionPresets'
import { useReducedMotion } from '../../hooks/useReducedMotion'

export interface ScrollProgressProps {
  className?: string
}

/** Thin green-to-gold bar at the top of the window that fills as the page scrolls. */
export const ScrollProgress: React.FC<ScrollProgressProps> = ({ className }) => {
  const reduced = useReducedMotion()
  const { scrollYProgress } = useScroll()
  const smooth = useSpring(scrollYProgress, SPRING_SOFT)

  return (
    <motion.div
      aria-hidden="true"
      className={cn(
        'pointer-events-none fixed inset-x-0 top-0 z-[60] h-1 origin-left bg-gradient-to-r from-rv-green via-rv-green-bright to-rv-gold',
        className,
      )}
      style={{ scaleX: reduced ? scrollYProgress : smooth }}
    />
  )
}

export default ScrollProgress
