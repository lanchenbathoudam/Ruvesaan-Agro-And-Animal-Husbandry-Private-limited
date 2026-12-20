import React from 'react'
import { motion } from 'motion/react'
import '@fontsource-variable/fraunces'
import { useReducedMotion } from '../landing/hooks/useReducedMotion'

const NAME = 'RUVESSAN'.split('')

interface HeroBackdropProps {
  /** Position/size of the R in front of the name (Tailwind classes). */
  subjectClassName?: string
  /** Vertical position of the huge name (Tailwind classes). */
  nameClassName?: string
}

/**
 * Shared hero for the landing and login pages:
 * deep green-black taken from the logo, the name huge with one letter per column,
 * the R standing in front of it, and a light that sweeps across everything.
 */
export const HeroBackdrop: React.FC<HeroBackdropProps> = ({
  subjectClassName = 'left-1/2 -translate-x-1/2 bottom-[14vh] h-auto w-[88vw] md:bottom-[8vh] md:h-[58vh] md:w-auto',
  nameClassName = 'top-[44%] -translate-y-1/2 md:top-[34%]',
}) => {
  const reduced = useReducedMotion()

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#031009] bg-[radial-gradient(ellipse_at_50%_65%,#0d3d17_0%,#06200d_42%,#020a05_100%)]"
    >
      {/* The name: huge, one letter per column */}
      <div className={`absolute inset-x-0 grid grid-cols-8 ${nameClassName}`}>
        {NAME.map((ch, i) => (
          <motion.span
            key={i}
            initial={reduced ? false : { opacity: 0, y: 70 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.1 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
            className="select-none bg-linear-to-b from-[#34a041] to-[#0b3513] bg-clip-text text-center text-[15vw] font-black uppercase leading-[0.8] text-transparent"
            style={{ fontFamily: "'Fraunces Variable', Georgia, serif", fontVariationSettings: "'opsz' 144, 'SOFT' 0, 'WONK' 1" }}
          >
            {ch}
          </motion.span>
        ))}
      </div>

      {/* The R, in front of the name */}
      <motion.img
        src="/hero-r.png"
        alt=""
        initial={reduced ? false : { opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1, delay: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className={`absolute max-w-none ${subjectClassName}`}
      />

      {/* A light sweeps across */}
      {!reduced && (
        <motion.div
          className="absolute -inset-y-10 left-0 w-[35%] -skew-x-12 bg-linear-to-r from-transparent via-[#fff3c4]/20 to-transparent mix-blend-screen"
          initial={{ x: '-110%' }}
          animate={{ x: '400%' }}
          transition={{ duration: 3, delay: 1.6, repeat: Infinity, repeatDelay: 5, ease: 'easeInOut' }}
        />
      )}
    </div>
  )
}

export default HeroBackdrop
