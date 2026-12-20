import React from 'react'
import { motion } from 'motion/react'
import HeroBackdrop from './HeroBackdrop'
import { useReducedMotion } from '../landing/hooks/useReducedMotion'

/** Shared look of the sign-in and sign-up screens: the R hero on the left, the card on the right. */
export const AuthShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const reduced = useReducedMotion()
  return (
    <div className="relative isolate min-h-dvh overflow-x-hidden bg-[#020a05] font-sans text-white">
      <HeroBackdrop
        subjectClassName="left-1/2 -translate-x-1/2 top-[9vh] h-[28vh] w-auto lg:left-[28%] lg:top-auto lg:bottom-[6vh] lg:h-[76vh]"
        nameClassName="top-[9vh] lg:top-[11%]"
      />
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-7xl items-end justify-center px-4 pb-8 pt-[40vh] lg:items-center lg:justify-end lg:px-[6vw] lg:pb-6 lg:pt-[10vh]">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-[24rem]"
        >
          {children}
        </motion.div>
      </div>
    </div>
  )
}

export default AuthShell
