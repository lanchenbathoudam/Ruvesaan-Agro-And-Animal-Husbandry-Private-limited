import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Home, Leaf, Package, Phone, Sprout } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { BRAND } from '../landing/lib/brand'
import FieldScene from '../components/FieldScene'
import RuvessanLogo from '../components/RuvessanLogo'

const NAV = [
  { label: 'Home', href: '/', icon: Home, current: true },
  { label: 'Services', href: '/#services', icon: Leaf },
  { label: 'About', href: '/#about', icon: Sprout },
  { label: 'Products', href: '/#products', icon: Package },
  { label: 'Contact', href: '/#contact', icon: Phone },
] as const

const wordmark = { fontFamily: "'Fraunces Variable', Georgia, serif" }

/** Home page: one screen. A sunrise field, the name across it, a glass bar on top. */
export const LandingPage: React.FC = () => {
  const { user } = useAuth()

  return (
    <section className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-[#e9c78c] font-sans">
      <FieldScene />

      <header className="relative z-20 px-3 pt-3 sm:px-8 sm:pt-6">
        <nav
          aria-label="Main"
          className="mx-auto flex max-w-[1500px] items-center gap-4 rounded-full border border-[#b8f08a]/40 bg-[#0f3a17]/55 py-2 pl-3 pr-2 text-white shadow-[0_0_28px_rgba(120,230,80,.25),inset_0_1px_0_rgba(255,255,255,.25)] backdrop-blur-md sm:pl-5 sm:pr-3"
        >
          <Link to="/" aria-label={`${BRAND.name} home`} className="flex shrink-0 items-center gap-3 rounded-full">
            <RuvessanLogo size={44} />
            <span aria-hidden="true" className="hidden h-8 w-px bg-[#b8f08a]/50 sm:block" />
            <span className="text-lg font-bold uppercase tracking-[0.12em] sm:text-xl" style={wordmark}>
              {BRAND.name}
            </span>
          </Link>

          <ul className="mx-auto hidden items-center gap-1 lg:flex">
            {NAV.map(({ label, href, icon: Icon, ...rest }) => {
              const current = 'current' in rest
              return (
                <li key={label}>
                  <a
                    href={href}
                    aria-current={current ? 'page' : undefined}
                    className={`inline-flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                      current
                        ? 'border border-[#b8f08a]/60 bg-[#1f6a22]/70 shadow-[0_0_16px_rgba(140,240,90,.35)]'
                        : 'text-white/90 hover:bg-white/10'
                    }`}
                  >
                    <Icon size={20} className={current ? 'text-white' : 'text-[#9fe56a]'} aria-hidden="true" />
                    {label}
                  </a>
                </li>
              )
            })}
          </ul>

          <span aria-hidden="true" className="hidden h-9 w-px bg-[#b8f08a]/50 lg:block" />

          <Link
            to={user ? '/dashboard' : '/login'}
            className="ml-auto inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#f6b90f] px-5 text-[15px] font-semibold text-black transition-colors hover:bg-[#ffc933] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:ml-0"
          >
            {user ? 'Open dashboard' : 'Staff Sign-in'}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <div className="relative z-10 flex flex-1 flex-col items-center px-4 pt-[9vh] text-center">
        <h1
          className="bg-linear-to-b from-[#3fae2a] to-[#0a4a0c] bg-clip-text pb-2 text-[min(14vw,24vh)] font-black uppercase leading-[0.95] tracking-[0.02em] text-transparent [filter:drop-shadow(0_3px_4px_rgba(0,50,0,.35))]"
          style={{ ...wordmark, fontVariationSettings: "'opsz' 144, 'SOFT' 0, 'WONK' 1" }}
        >
          {BRAND.name}
          <span className="sr-only"> — {BRAND.descriptor}</span>
        </h1>

        <div aria-hidden="true" className="mt-2 flex w-full max-w-[55vw] items-center gap-3">
          <span className="h-0.5 flex-1 bg-[#0d4a12]/80" />
          <Leaf size={30} className="-mt-3 rotate-[-20deg] fill-[#1f7a1f] text-[#0d4a12]" />
          <span className="h-0.5 flex-1 bg-[#0d4a12]/80" />
        </div>

        <p className="mt-4 text-sm font-extrabold uppercase tracking-[0.45em] text-[#0d4a12] sm:text-xl">
          Pure&nbsp;&nbsp;•&nbsp;&nbsp;Fresh&nbsp;&nbsp;•&nbsp;&nbsp;Natural
        </p>

        <p className="mt-4 text-sm font-medium text-[#3b4a1c] sm:text-base">
          <Link to="/terms" className="hover:underline">Terms &amp; Conditions</Link>
          <span className="mx-3" aria-hidden="true">•</span>
          <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
          <span className="mx-3" aria-hidden="true">•</span>© {new Date().getFullYear()} {BRAND.name}
        </p>
      </div>
    </section>
  )
}

export default LandingPage
