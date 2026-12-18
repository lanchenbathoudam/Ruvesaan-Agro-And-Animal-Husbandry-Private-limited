import React, { useEffect, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Milk,
  ClipboardList,
  LineChart,
  Truck,
  Wallet,
  FileSpreadsheet,
  Settings,
  LogOut,
  X,
  AlertTriangle,
  RefreshCw,
  MoreHorizontal,
  Sparkles,
  Store,
  Receipt,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFarm } from '../context/FarmContext'
import AmbientBackground from './AmbientBackground'
import Topbar from './Topbar'
import CowIcon from './CowIcon'
import { useScrollLock } from '../hooks/useScrollLock'
import OfflineBanner from './OfflineBanner'

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>
  badge?: string
}

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth()
  const { cows, isLoading, isError, errorMessage, refetchAll } = useFarm()
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const location = useLocation()

  // Close the drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  // Lock body scroll while the drawer is open (shared counter, so modals over the drawer are safe)
  useScrollLock(mobileMenuOpen)

  // The assistant is a fixed-height chat: the shell is bounded so the input never leaves the screen
  const isChat = location.pathname.startsWith('/assistant')

  const tabs = [
    { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
    { to: '/milk-entry', label: 'Milk', icon: Milk },
    { to: '/cows', label: 'Cows', icon: CowIcon },
    { to: '/records', label: 'Records', icon: ClipboardList },
  ]

  const navItems: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/cows', label: 'Cows Register', icon: CowIcon, badge: cows.length > 0 ? String(cows.length) : undefined },
    { to: '/milk-entry', label: 'Milking Session', icon: Milk, badge: 'New' },
    { to: '/records', label: 'Milk Records', icon: ClipboardList },
    { to: '/analytics', label: 'Analytics', icon: LineChart },
    { to: '/supply', label: 'Wholesale Supply', icon: Truck },
    { to: '/payments', label: 'Payments Ledger', icon: Wallet },
    { to: '/store', label: 'Farm Store', icon: Store },
    { to: '/expenses', label: 'Expenses', icon: Receipt },
    { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
    { to: '/assistant', label: 'AI Assistant', icon: Sparkles, badge: 'AI' },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className={`app-shell relative flex bg-transparent ${isChat ? 'h-[var(--vvh,100dvh)] min-h-0 overflow-hidden' : 'min-h-dvh'}`}>
      {/* Dynamic Fluid Glass Ambient Blobs */}
      <AmbientBackground />

      {/* Mobile Menu Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm xl:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Glass Sidebar */}
      <aside
        className={`fixed xl:sticky top-0 left-0 z-50 h-dvh w-72 max-w-[88vw] p-3 pl-[max(0.75rem,var(--sal))] pt-[max(0.75rem,var(--sat))] pb-[max(0.75rem,var(--sab))] transition-transform duration-300 ease-in-out shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full xl:translate-x-0'
        }`}
      >
        <div className="glass h-full rounded-4xl flex flex-col overflow-hidden">
          {/* Logo & Brand Header */}
          <div className="px-5 py-5 flex items-center justify-between border-b border-black/5 dark:border-white/10 shrink-0">
            <div className="flex items-center gap-3">
              <img
                src="/ruvessan-logo.png"
                alt="Ruvessan logo"
                className="w-14 h-14 object-contain shrink-0 drop-shadow-md"
              />
              <div>
                <h1 className="text-lg font-bold text-neutral-900 dark:text-white leading-tight tracking-tight">
                  DairyTrack
                </h1>
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  Farm Ops & Production
                </p>
              </div>
            </div>
            <button
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close menu"
              className="xl:hidden w-11 h-11 -mr-2 flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
            >
              <X size={20} />
            </button>
          </div>

          {/* Quick Barn Milk Entry Highlight Button */}
          <div className="px-3 pt-3 pb-2 shrink-0">
            <NavLink
              to="/milk-entry"
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `group relative flex items-center justify-between px-4 py-3.5 rounded-2xl overflow-hidden transition-all duration-300 border ${
                  isActive
                    ? 'border-emerald-500/80 shadow-lg shadow-emerald-500/20 bg-emerald-500/15 text-emerald-900 dark:text-white font-semibold'
                    : 'border-white/40 dark:border-white/10 hover:shadow-md bg-white/50 dark:bg-white/5 hover:border-emerald-500/40 text-neutral-800 dark:text-neutral-200'
                }`
              }
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-emerald-500 text-white shadow-sm">
                  <Milk size={18} />
                </div>
                <span className="text-sm font-semibold">Record Milking</span>
              </div>
              <span className="font-tele inline-flex items-center gap-1.5 text-mini font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                <span className="live-dot !w-1.5 !h-1.5" />
                LIVE
              </span>
            </NavLink>
          </div>

          {/* Main Navigation Links */}
          <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `group relative flex items-center justify-between px-4 py-3.5 rounded-2xl text-[15px] font-medium transition-all duration-200 overflow-hidden ${
                      isActive
                        ? 'bg-linear-to-br from-emerald-600 to-emerald-700 text-white shadow-md shadow-emerald-600/30'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10 hover:text-neutral-900 dark:hover:text-white'
                    }`
                  }
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Icon size={22} />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className="font-tele text-xs font-bold px-2.5 py-1 rounded-full bg-black/10 dark:bg-white/20">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              )
            })}
          </nav>

          {/* User Profile & Logout Bottom Card */}
          <div className="px-3 pb-3 pt-2 border-t border-black/5 dark:border-white/10 shrink-0">
            <div className="glass rounded-2xl p-2.5">
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-10 h-10 rounded-xl icon-chip icon-chip-emerald shrink-0 text-sm font-bold">
                  {user?.first_name?.[0] || user?.username?.[0]?.toUpperCase() || 'F'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                    {user?.first_name ? `${user.first_name} ${user.last_name}`.trim() : user?.username || 'Farm User'}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 capitalize">
                    {user?.role?.toLowerCase() || 'Admin'}
                  </p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-1.5 text-sm font-medium text-rose-600 dark:text-rose-400 py-2.5 rounded-xl hover:bg-rose-500/10 border border-rose-500/20 transition-colors cursor-pointer"
              >
                <LogOut size={16} />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className={`relative z-10 flex-1 flex flex-col min-w-0 min-h-0 pb-[calc(var(--bottom-nav-h)+var(--sab))] xl:pb-0 ${isChat ? 'overflow-hidden' : 'overflow-y-auto'}`}>
        <Topbar onOpenMenu={() => setMobileMenuOpen(true)} />
        <OfflineBanner />
        <div className={`p-4 pl-[max(1rem,var(--sal))] pr-[max(1rem,var(--sar))] sm:p-6 lg:p-8 flex-1 max-w-7xl w-full mx-auto space-y-6 ${isChat ? 'min-h-0 flex flex-col' : ''}`}>
          {isError && (
            <div className="p-4 rounded-2xl glass border border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs">
                <AlertTriangle size={18} className="text-rose-500 shrink-0" />
                <div>
                  <span className="font-bold">Backend API Sync Error: </span>
                  <span>{errorMessage || 'Could not reach the DairyTrack server. Ensure Django backend is running.'}</span>
                </div>
              </div>
              <button
                onClick={refetchAll}
                className="px-3 py-1.5 rounded-xl glass text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-black/5 cursor-pointer shrink-0"
              >
                <RefreshCw size={12} /> Retry
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse">
              {[1, 2, 3].map(n => (
                <div key={n} className="glass rounded-3xl h-32 p-5" />
              ))}
            </div>
          ) : (
            children
          )}
        </div>
      </main>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Primary"
        className="app-bottom-nav xl:hidden fixed bottom-0 inset-x-0 z-40 glass-topbar border-t border-black/5 dark:border-white/10 border-b-0 grid grid-cols-5 pb-[var(--sab)] pl-[var(--sal)] pr-[var(--sar)]"
        style={{ minHeight: 'calc(var(--bottom-nav-h) + var(--sab))' }}
      >
        {tabs.map(t => {
          const Icon = t.icon
          return (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              aria-label={t.label}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-1 text-mini font-semibold transition-colors ${
                  isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500 dark:text-neutral-400'
                }`
              }
            >
              <Icon size={22} />
              <span className="nav-label text-center leading-tight">{t.label}</span>
            </NavLink>
          )
        })}
        <button
          type="button"
          aria-label="More"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-mini font-semibold text-neutral-500 dark:text-neutral-400 cursor-pointer"
        >
          <MoreHorizontal size={22} />
          <span className="nav-label text-center leading-tight">More</span>
        </button>
      </nav>
    </div>
  )
}

export default Layout
