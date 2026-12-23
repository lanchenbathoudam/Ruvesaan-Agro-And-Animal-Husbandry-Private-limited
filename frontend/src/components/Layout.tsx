import { PageSkeleton } from './Skeleton'
import React, { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Milk,
  UsersRound,
  ClipboardList,
  LineChart,
  Truck,
  Wallet,
  FileSpreadsheet,
  Settings,
  LogOut,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  AlertTriangle,
  RefreshCw,
  MoreHorizontal,
  Sparkles,
  Store,
  Receipt,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFarm } from '../context/FarmContext'
import { useI18n } from '../context/I18nContext'
import AmbientBackground from './AmbientBackground'
import Topbar from './Topbar'
import CowIcon from './CowIcon'
import { useScrollLock } from '../hooks/useScrollLock'
import OfflineBanner from './OfflineBanner'
import LiquidGlassDefs from './LiquidGlassDefs'
import { useGlassPointer } from './useGlassPointer'
import { useMicroMotion } from './useMicroMotion'

interface NavItem {
  to: string
  label: string
  icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>
  badge?: string
}

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth()
  const { cows, isLoading, isError, errorMessage, refetchAll } = useFarm()
  const { t, tx } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuPath, setMenuPath] = useState<string | null>(null)
  const mobileMenuOpen = menuPath === location.pathname
  const setMobileMenuOpen = (open: boolean) => setMenuPath(open ? location.pathname : null)
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('rv:sidebar') === '1' } catch { return false }
  })
  const toggleSidebar = () => {
    setCollapsed(!collapsed)
    try { localStorage.setItem('rv:sidebar', collapsed ? '0' : '1') } catch { /* keep for this session */ }
  }
  // Only the desktop sidebar shrinks; the mobile drawer always shows labels.
  const hide = collapsed ? 'xl:hidden' : ''
  useGlassPointer()
  useMicroMotion()

  // Lock body scroll while the drawer is open (shared counter, so modals over the drawer are safe)
  useScrollLock(mobileMenuOpen)

  // The assistant is a fixed-height chat: the shell is bounded so the input never leaves the screen
  const isChat = location.pathname.startsWith('/assistant')

  const tabs = [
    { to: '/dashboard', label: t('tab.home'), icon: LayoutDashboard, end: true },
    { to: '/milk-entry', label: t('tab.milk'), icon: Milk },
    { to: '/cows', label: t('tab.cows'), icon: CowIcon },
    { to: '/records', label: t('tab.records'), icon: ClipboardList },
  ]

  const navItems: NavItem[] = [
    { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
    { to: '/cows', label: t('nav.cows'), icon: CowIcon, badge: cows.length > 0 ? String(cows.length) : undefined },
    { to: '/milk-entry', label: t('nav.milkEntry'), icon: Milk },
    { to: '/records', label: t('nav.records'), icon: ClipboardList },
    { to: '/analytics', label: t('nav.analytics'), icon: LineChart },
    { to: '/supply', label: t('nav.supply'), icon: Truck },
    { to: '/payments', label: t('nav.payments'), icon: Wallet },
    { to: '/store', label: t('nav.store'), icon: Store },
    { to: '/expenses', label: t('nav.expenses'), icon: Receipt },
    { to: '/reports', label: t('nav.reports'), icon: FileSpreadsheet },
    { to: '/assistant', label: t('nav.assistant'), icon: Sparkles },
    // Only administrators can manage accounts.
    ...(user?.role === 'ADMIN' ? [{ to: '/users', label: tx('User accounts'), icon: UsersRound }] : []),
    { to: '/settings', label: t('nav.settings'), icon: Settings },
  ]

  const handleLogout = async () => {
    // Leave for the landing page first: once the user is cleared, the route guard would send us to /login.
    navigate('/', { replace: true })
    await logout()
  }

  return (
    <div className={`app-shell relative flex bg-transparent ${isChat ? 'h-(--vvh,100dvh) min-h-0 overflow-hidden' : 'min-h-dvh'}`}>
      {/* Dynamic Fluid Glass Ambient Blobs */}
      <AmbientBackground />
      <LiquidGlassDefs />

      {/* Mobile Menu Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm xl:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Glass Sidebar */}
      <aside
        className={`fixed xl:sticky top-0 left-0 z-50 h-dvh w-72 ${collapsed ? 'xl:w-28' : ''} max-w-[88vw] p-3 pl-[max(0.75rem,var(--sal))] pt-[max(0.75rem,var(--sat))] pb-[max(0.75rem,var(--sab))] transition-[translate] duration-200 ease-in-out shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full xl:translate-x-0'
        }`}
      >
        <div className="glass glass-lens h-full rounded-4xl flex flex-col overflow-hidden">
          {/* Logo & Brand Header */}
          <div className={`px-5 pt-8 pb-5 flex items-center justify-between ${collapsed ? 'xl:flex-col xl:gap-3 xl:px-2' : ''} border-b border-black/5 dark:border-white/10 shrink-0`}>
            <div className="flex items-center gap-3">
              <img
                src="/ruvessan-logo-r.png"
                alt="Ruvessan logo"
                className="w-14 h-14 object-contain shrink-0 drop-shadow-md"
              />
              <div className={hide}>
                <h1 className="text-lg font-bold text-neutral-900 dark:text-white leading-tight tracking-tight">
                  Ruvessan
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={collapsed ? 'Expand sidebar' : 'Shrink sidebar'}
              aria-expanded={!collapsed}
              className="hidden xl:flex w-8 h-8 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
            <button
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close menu"
              className="xl:hidden w-11 h-11 -mr-2 flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
            >
              <X size={20} />
            </button>
          </div>

          {/* Main Navigation Links */}
          <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `group relative flex items-center justify-between px-4 py-3.5 rounded-2xl text-[15px] font-medium transition-all duration-200 overflow-hidden ${collapsed ? 'xl:justify-center xl:px-0' : ''} ${
                      isActive
                        ? 'bg-linear-to-br from-emerald-600 to-emerald-700 text-white shadow-md shadow-emerald-600/30'
                        : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10 hover:text-neutral-900 dark:hover:text-white'
                    }`
                  }
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Icon size={22} />
                    <span className={`truncate ${hide}`}>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className={`font-tele text-xs font-bold px-2.5 py-1 rounded-full bg-black/10 dark:bg-white/20 ${hide}`}>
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
                <div className={`min-w-0 flex-1 ${hide}`}>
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
                aria-label={t('nav.signOut')}
                className="w-full flex items-center justify-center gap-1.5 text-sm font-medium text-rose-600 dark:text-rose-400 py-2.5 rounded-xl hover:bg-rose-500/10 border border-rose-500/20 transition-colors cursor-pointer"
              >
                <LogOut size={16} />
                <span className={hide}>{t('nav.signOut')}</span>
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
                  <span>{errorMessage || 'Could not reach the Ruvessan server. Ensure Django backend is running.'}</span>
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
            <PageSkeleton />
          ) : (
            children
          )}
        </div>
      </main>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Primary"
        className="app-bottom-nav xl:hidden fixed bottom-0 inset-x-0 z-40 glass-topbar border-t border-black/5 dark:border-white/10 border-b-0 grid grid-cols-5 pb-(--sab) pl-(--sal) pr-(--sar)"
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
          <span className="nav-label text-center leading-tight">{t('tab.more')}</span>
        </button>
      </nav>
    </div>
  )
}

export default Layout
