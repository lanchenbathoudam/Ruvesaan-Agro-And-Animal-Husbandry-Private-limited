import React from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check } from 'lucide-react'

/** Green tick that pops in the moment a field becomes valid. Place inside a `relative` wrapper. */
export const FieldTick: React.FC<{ show: boolean; className?: string }> = ({ show, className = 'right-4' }) => (
  <span aria-hidden="true" className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${className}`}>
    <AnimatePresence>
      {show && (
        <motion.span
          initial={{ scale: 0, opacity: 0, rotate: -40 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          exit={{ scale: 0, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 520, damping: 22 }}
          className="flex h-5 w-5 items-center justify-center rounded-full bg-[#38bdf8] text-black shadow-[0_0_10px_rgba(56,189,248,0.6)]"
        >
          <Check size={12} strokeWidth={3.5} />
        </motion.span>
      )}
    </AnimatePresence>
  </span>
)

export default FieldTick
