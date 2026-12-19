import type { Transition, Variants } from 'motion/react'

/** Shared timing so every landing component moves the same way. */
export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]

export const DURATION = {
  fast: 0.2,
  base: 0.45,
  slow: 0.8,
} as const

export const SPRING_SOFT: Transition = { type: 'spring', stiffness: 120, damping: 20, mass: 0.8 }
export const SPRING_SNAPPY: Transition = { type: 'spring', stiffness: 300, damping: 26 }

/** Only transform and opacity are animated (cheap on the GPU, no layout work). */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE_OUT } },
}

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: DURATION.base, ease: EASE_OUT } },
}

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: { opacity: 1, scale: 1, transition: { duration: DURATION.base, ease: EASE_OUT } },
}

/** Parent variant: children using fadeUp/fadeIn/scaleIn animate one after another. */
export const stagger = (gap = 0.08, delay = 0): Variants => ({
  hidden: {},
  visible: { transition: { staggerChildren: gap, delayChildren: delay } },
})

/** Reduced-motion stand-ins: no movement, content simply appears. */
export const reducedVariants: Variants = {
  hidden: { opacity: 1 },
  visible: { opacity: 1 },
}
