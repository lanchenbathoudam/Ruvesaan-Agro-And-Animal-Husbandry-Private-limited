import React from 'react'
import { motion } from 'motion/react'
import { cn } from '../../lib/cn'
import { fadeIn, fadeUp, scaleIn } from '../../lib/motionPresets'
import { useReducedMotion } from '../../hooks/useReducedMotion'

const VARIANTS = { fadeUp, fadeIn, scaleIn } as const

export interface ScrollRevealProps {
  children: React.ReactNode
  className?: string
  variant?: keyof typeof VARIANTS
  /** Seconds to wait once visible. For lists, pass index * 0.08. */
  delay?: number
  /** Replay every time it scrolls into view. Default: reveal once. */
  repeat?: boolean
}

/**
 * Fades its children in when they scroll into view (opacity and transform only).
 * With reduced motion the children are rendered plainly: visible, no wrapper animation.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className,
  variant = 'fadeUp',
  delay = 0,
  repeat = false,
}) => {
  const reduced = useReducedMotion()
  if (reduced) return <div className={className}>{children}</div>

  const v = VARIANTS[variant]
  return (
    <motion.div
      className={cn(className)}
      variants={v}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: !repeat, margin: '0px 0px -10% 0px' }}
      transition={delay ? { delay } : undefined}
    >
      {children}
    </motion.div>
  )
}

export default ScrollReveal
