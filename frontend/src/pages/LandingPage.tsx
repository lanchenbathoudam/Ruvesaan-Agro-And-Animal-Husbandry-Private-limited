import React from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { BRAND } from '../landing/lib/brand'
import HeroBackdrop from '../components/HeroBackdrop'

/** Home page: one full-screen hero. Photo (the R) in front of a huge name, a light sweeping across. */
export const LandingPage: React.FC = () => {
  const { user } = useAuth()
  return (
    <section className="relative isolate min-h-dvh overflow-hidden bg-[#020a05] font-sans text-white">
      <h1 className="sr-only">{BRAND.name} — {BRAND.descriptor}</h1>
      <HeroBackdrop />

      <header className="relative z-40 flex items-center justify-between px-5 pt-5 sm:px-10 sm:pt-7">
        <p className="text-sm font-semibold tracking-wide">
          {BRAND.name} <span className="hidden font-normal text-white/60 sm:inline">· {BRAND.descriptor}</span>
        </p>
        <nav aria-label="Main">
          <Link
            to={user ? '/dashboard' : '/login'}
            className="inline-flex h-10 items-center rounded-full bg-[#f2b705] px-5 text-sm font-semibold text-black transition-colors hover:bg-[#ffc81f]"
          >
            {user ? 'Open dashboard' : 'Staff sign-in'}
          </Link>
        </nav>
      </header>

      <div className="absolute inset-x-0 bottom-0 z-40 flex flex-col items-center gap-3 px-5 pb-6 text-center">
        <p className="text-xs font-medium uppercase tracking-[0.35em] text-white/80 sm:text-sm">Pure · Fresh · Natural</p>
        <p className="text-xs text-white/50">
          <Link to="/terms" className="hover:text-white hover:underline">Terms &amp; Conditions</Link>
          <span className="mx-2">·</span>
          <Link to="/privacy" className="hover:text-white hover:underline">Privacy Policy</Link>
          <span className="mx-2">·</span>© {new Date().getFullYear()} {BRAND.name}
        </p>
      </div>
    </section>
  )
}

export default LandingPage
