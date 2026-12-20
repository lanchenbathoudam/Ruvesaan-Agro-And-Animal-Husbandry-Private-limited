import React from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { Moon, Sun } from 'lucide-react'
import '@fontsource-variable/fraunces'
import '../landing/landing.css'
import RuvessanLogo from '../components/RuvessanLogo'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { BRAND } from '../landing/lib/brand'

/**
 * Shell for every public page: skip link, header, main, footer.
 * Phase 3 turns the header into the floating glass navbar with scroll-spy.
 */
export const PublicLayout: React.FC = () => {
  const { user, isLoading } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { pathname } = useLocation()

  // The home page is one full-screen hero with its own top bar and footer links.
  if (pathname === '/') {
    return (
      <main id="main" tabIndex={-1} className="outline-none">
        <React.Suspense fallback={<div className="min-h-dvh bg-[#020a05]" role="status" aria-label="Loading" />}>
          <Outlet />
        </React.Suspense>
      </main>
    )
  }

  return (
    <div className="rv-landing">
      <a href="#main" className="rv-skip-link">Skip to content</a>

      <header className="sticky top-0 z-40 px-4 sm:px-8 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <nav
          aria-label="Main"
          className="glass mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full px-3 sm:px-5 py-2"
        >
          <Link to="/" className="flex items-center gap-2.5 rounded-full" aria-label={`${BRAND.name} home`}>
            <RuvessanLogo size={34} />
            <span className="rv-display text-lg text-rv-ink">{BRAND.name}</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="grid h-10 w-10 place-items-center rounded-full text-rv-ink hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {isLoading ? (
              <span className="rv-nav-cta-slot" aria-hidden="true" />
            ) : (
              <Link
                to={user ? '/dashboard' : '/login'}
                className="inline-flex h-10 min-w-[9rem] items-center justify-center rounded-full bg-rv-green px-5 text-sm font-semibold text-rv-on-green hover:brightness-110"
              >
                {user ? 'Open dashboard' : 'Log in'}
              </Link>
            )}
          </div>
        </nav>
      </header>

      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <React.Suspense fallback={<div className="min-h-[60vh]" role="status" aria-label="Loading" />}>
          <Outlet />
        </React.Suspense>
      </main>

      <footer className="px-4 sm:px-8 py-8 text-center text-sm text-rv-ink-soft">
        <p>
          <span className="rv-display text-rv-ink">{BRAND.name}</span> · {BRAND.descriptor}
        </p>
        <p className="mt-1">© {new Date().getFullYear()} {BRAND.name}</p>
        <p className="mt-2 flex items-center justify-center gap-4">
          <Link to="/terms" className="hover:underline">Terms &amp; Conditions</Link>
          <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
        </p>
      </footer>
    </div>
  )
}

export default PublicLayout
