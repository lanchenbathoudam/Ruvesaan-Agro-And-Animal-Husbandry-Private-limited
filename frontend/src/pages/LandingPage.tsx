import React from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { BRAND } from '../landing/lib/brand'

/**
 * Phase 1 shell. Phase 3 replaces this with the real sections
 * (Hero, Stats, Features, Showcase, Process, Proof, CTA) from src/landing/sections.
 * Only copy that already exists on the login page is used here.
 */
export const LandingPage: React.FC = () => {
  const { user } = useAuth()
  return (
    <section className="mx-auto flex min-h-[70vh] max-w-4xl flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-rv-gold-text">{BRAND.descriptor}</p>
      <h1 className="rv-display mt-4 text-5xl text-rv-ink sm:text-6xl">{BRAND.tagline}</h1>
      <p className="mt-4 max-w-xl text-lg text-rv-ink-soft">Dairy production management</p>
      <Link
        to={user ? '/dashboard' : '/login'}
        className="mt-8 inline-flex h-12 items-center justify-center rounded-full bg-rv-green px-8 font-semibold text-rv-on-green hover:brightness-110"
      >
        {user ? 'Open dashboard' : 'Staff sign-in'}
      </Link>
    </section>
  )
}

export default LandingPage
