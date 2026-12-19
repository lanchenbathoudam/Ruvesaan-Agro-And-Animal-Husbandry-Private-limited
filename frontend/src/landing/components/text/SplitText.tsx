import React from 'react'
import { motion, type Variants } from 'motion/react'
import { cn } from '../../lib/cn'
import { DURATION, EASE_OUT } from '../../lib/motionPresets'
import { useReducedMotion } from '../../hooks/useReducedMotion'

const TAGS = {
  h1: motion.h1,
  h2: motion.h2,
  h3: motion.h3,
  p: motion.p,
  span: motion.span,
  div: motion.div,
} as const

export interface SplitTextProps {
  text: string
  as?: keyof typeof TAGS
  className?: string
  /** Seconds between words. */
  stagger?: number
  /** Seconds before the first word. */
  delay?: number
}

const word: Variants = {
  hidden: { opacity: 0, y: '0.6em' },
  visible: { opacity: 1, y: 0, transition: { duration: DURATION.slow, ease: EASE_OUT } },
}

/**
 * Headline that rises in word by word when scrolled into view.
 * Screen readers get the full sentence once (visually hidden copy); the animated words are aria-hidden.
 * With reduced motion it renders the plain text.
 */
export const SplitText: React.FC<SplitTextProps> = ({ text, as = 'h2', className, stagger = 0.06, delay = 0 }) => {
  const reduced = useReducedMotion()

  if (reduced) {
    const Plain = as
    return <Plain className={className}>{text}</Plain>
  }

  const Tag = TAGS[as]
  const words = text.split(/\s+/).filter(Boolean)
  return (
    <Tag
      className={cn(className)}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      variants={{ hidden: {}, visible: { transition: { staggerChildren: stagger, delayChildren: delay } } }}
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((w, i) => (
          <React.Fragment key={`${w}-${i}`}>
            <motion.span variants={word} className="inline-block will-change-transform">
              {w}
            </motion.span>
            {i < words.length - 1 ? ' ' : null}
          </React.Fragment>
        ))}
      </span>
    </Tag>
  )
}

export default SplitText
