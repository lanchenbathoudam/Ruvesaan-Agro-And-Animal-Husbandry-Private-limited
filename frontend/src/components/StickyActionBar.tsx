import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useReducedMotion } from '../landing/hooks/useReducedMotion'

interface StickyActionBarProps {
  /** The page's own action buttons. The bar slides up once these scroll out of view. */
  watchRef: React.RefObject<HTMLElement | null>
  children: React.ReactNode
}

/** Floating action bar that keeps the main buttons within reach after they scroll away. */
export const StickyActionBar: React.FC<StickyActionBarProps> = ({ watchRef, children }) => {
  const reduced = useReducedMotion()
  const [show, setShow] = useState(false)

  useEffect(() => {
    const el = watchRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => setShow(!entry.isIntersecting), { threshold: 0 })
    io.observe(el)
    return () => io.disconnect()
  }, [watchRef])

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {show && (
        <motion.div
          role="region"
          aria-label="Quick actions"
          initial={reduced ? false : { y: 90, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reduced ? { opacity: 0 } : { y: 90, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className="fixed! inset-x-3 bottom-[calc(var(--bottom-nav-h,0px)+var(--sab,0px)+0.75rem)] z-30 mx-auto flex max-w-md items-center justify-center gap-2 rounded-2xl glass-strong p-2 shadow-xl shadow-black/20 xl:inset-x-auto xl:bottom-6 xl:right-8 xl:mx-0"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export default StickyActionBar
