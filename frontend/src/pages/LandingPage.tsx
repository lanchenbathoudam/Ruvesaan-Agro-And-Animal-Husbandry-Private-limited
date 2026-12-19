import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ClipboardList, LineChart, Milk, Sparkles, Store, Truck, Wallet } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { BRAND } from '../landing/lib/brand'
import { Aurora } from '../landing/components/backgrounds'
import { GlassCard } from '../landing/components/cards'
import CowIcon from '../components/CowIcon'

const FEATURES = [
  { icon: Milk, title: 'Milking sessions', text: 'Log every milking in seconds, cow by cow.' },
  { icon: CowIcon, title: 'Cows register', text: 'Keep your whole herd and its records in one place.' },
  { icon: ClipboardList, title: 'Milk records', text: 'Browse and review daily production history.' },
  { icon: LineChart, title: 'Analytics', text: 'See production trends and spot changes early.' },
  { icon: Truck, title: 'Wholesale supply', text: 'Track milk supplied to your buyers.' },
  { icon: Wallet, title: 'Payments ledger', text: 'Know what is paid and what is pending.' },
  { icon: Store, title: 'Farm store', text: 'Browse fresh farm products from our catalogue.' },
  { icon: Sparkles, title: 'AI assistant', text: 'Ask questions about your farm data in plain words.' },
] as const

export const LandingPage: React.FC = () => {
  const { user } = useAuth()

  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <Aurora />
        <div className="relative z-10 mx-auto flex min-h-[70vh] max-w-4xl flex-col items-center justify-center px-6 py-16 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-rv-gold-text">{BRAND.descriptor}</p>
          <h1 className="rv-display mt-4 text-5xl text-rv-ink sm:text-6xl">{BRAND.tagline}</h1>
          <p className="mt-4 max-w-xl text-lg text-rv-ink-soft">
            Dairy production management, from the milking shed to the ledger.
          </p>
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
            <Link
              to={user ? '/dashboard' : '/login'}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-rv-green px-8 font-semibold text-rv-on-green hover:brightness-110"
            >
              {user ? 'Open dashboard' : 'Staff sign-in'}
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            {!user && (
              <Link
                to="/register"
                className="inline-flex h-12 items-center justify-center rounded-full bg-rv-green px-8 font-semibold text-rv-on-green hover:brightness-110"
              >
                Create buyer account
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Features */}
      <section aria-labelledby="features-title" className="mx-auto max-w-6xl px-4 py-14 sm:px-8">
        <h2 id="features-title" className="rv-display text-center text-3xl text-rv-ink sm:text-4xl">
          Everything the farm needs
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-rv-ink-soft">
          One simple place for daily dairy work.
        </p>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <GlassCard className="h-full">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-rv-green/15 text-rv-green">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <h3 className="rv-display mt-4 text-lg text-rv-ink">{title}</h3>
                <p className="mt-1 text-sm text-rv-ink-soft">{text}</p>
              </GlassCard>
            </li>
          ))}
        </ul>
      </section>

      {/* Closing call to action */}
      <section className="mx-auto max-w-4xl px-4 pb-16 sm:px-8">
        <GlassCard strong className="px-6 py-10 text-center sm:px-12">
          <h2 className="rv-display text-3xl text-rv-ink">Ready to get started?</h2>
          <p className="mx-auto mt-3 max-w-md text-rv-ink-soft">
            Farm staff can sign in to the dashboard. Buyers can create an account to browse the farm store.
          </p>
          <Link
            to={user ? '/dashboard' : '/login'}
            className="mt-6 inline-flex h-12 items-center justify-center rounded-full bg-rv-green px-8 font-semibold text-rv-on-green hover:brightness-110"
          >
            {user ? 'Open dashboard' : 'Log in'}
          </Link>
        </GlassCard>
      </section>
    </>
  )
}

export default LandingPage
