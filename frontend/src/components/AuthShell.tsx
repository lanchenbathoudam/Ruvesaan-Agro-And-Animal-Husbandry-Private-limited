import React from 'react'
import { motion } from 'motion/react'
import '@fontsource-variable/fraunces'
import { useReducedMotion } from '../landing/hooks/useReducedMotion'

const NAME = 'RUVESSAN'.split('')

/** Sign-in / sign-up screen: black page, a faint brand name behind, the card centred. */
export const AuthShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const reduced = useReducedMotion()
  return (
    <div className="relative isolate min-h-dvh overflow-x-hidden bg-black font-sans text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_35%,rgba(56,189,248,0.16)_0%,rgba(0,0,0,0)_62%)]"
      >
        <div className="absolute inset-x-0 top-1/2 grid -translate-y-1/2 grid-cols-8">
          {NAME.map((ch, i) => (
            <span
              key={i}
              className="select-none bg-linear-to-b from-white/[0.10] to-white/[0.02] bg-clip-text text-center text-[15vw] font-black uppercase leading-[0.8] text-transparent"
              style={{ fontFamily: "'Fraunces Variable', Georgia, serif", fontVariationSettings: "'opsz' 144, 'SOFT' 0, 'WONK' 1" }}
            >
              {ch}
            </span>
          ))}
        </div>
      </div>
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-7xl items-center justify-center px-4 py-8">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-[24rem]"
        >
          {children}
        </motion.div>
      </div>
    </div>
  )
}

export default AuthShell
