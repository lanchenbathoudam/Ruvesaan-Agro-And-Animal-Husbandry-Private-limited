import React, { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Sun, Moon, ChevronRight, Sunrise, Sunset, Menu } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import GlobalSearch from './GlobalSearch'
import { useI18n } from '../context/I18nContext'

const PAGE_TITLES: Record<string, string> = {
  '': 'Farm Overview',
  dashboard: 'Farm Overview',
  cows: 'Herd & Cow Registry',
  'milk-entry': 'Milking Session Capture',
  records: 'Historical Milk Records',
  analytics: 'Production Trends & Yields',
  supply: 'Wholesale Buyer Dispatch',
  payments: 'Financial Ledger & Payments',
  store: 'Farm Store & Sales',
  expenses: 'Farm Expenses',
  assistant: 'Farm AI Assistant',
  reports: 'Farm Performance Reports',
  settings: 'Farm Settings & Sync',
}

export const Topbar: React.FC<{ onOpenMenu?: () => void }> = ({ onOpenMenu }) => {
  const { theme, toggleTheme } = useTheme()
  const { user } = useAuth()
  const location = useLocation()
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 1000 * 30)
    return () => clearInterval(tick)
  }, [])

  const segment = location.pathname.replace(/^\//, '').split('/')[0]
  const { tx } = useI18n()
  const title = tx(PAGE_TITLES[segment] || 'Operations')

  const currentHour = now.getHours()
  const isMorning = currentHour < 14

  return (
    <div className="app-topbar sticky top-0 z-30 glass-topbar px-3 sm:px-8 py-[5px] sm:py-3.5 pt-[max(0.3125rem,var(--sat))] pl-[max(0.75rem,var(--sal))] pr-[max(0.75rem,var(--sar))] flex items-center justify-between gap-3">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 min-w-0 text-sm">
        <img src="/ruvessan-logo-r.png" alt="" width={32} height={32} className="w-8 h-8 object-contain shrink-0 xl:hidden" />
        <span className="text-neutral-400 dark:text-neutral-500 font-medium hidden sm:inline">Ruvessan</span>
        <ChevronRight size={14} className="text-neutral-300 dark:text-neutral-600 shrink-0 hidden sm:inline" />
        <span className="font-semibold text-neutral-900 dark:text-white truncate">{title}</span>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Search pages / shop / cows (Ctrl+K) */}
        <GlobalSearch />

        {/* Session Indicator Pill */}
        <span className="glass-pill font-tele hidden sm:inline-flex items-center gap-2 text-sm font-semibold px-3 py-1 text-emerald-700 dark:text-emerald-300 border-emerald-500/25">
          <span className="live-dot" />
          {isMorning ? <Sunrise size={14} className="text-emerald-500" /> : <Sunset size={14} className="text-emerald-500" />}
          <span>{isMorning ? tx('Morning Active') : tx('Evening Active')}</span>
        </span>

        {/* Date/Time Pill */}
        <span className="glass-pill font-tele hidden md:inline text-sm font-medium text-neutral-500 dark:text-neutral-400 tabular-nums px-3.5 py-1.5">
          {now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
          {'  ·  '}
          {now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
        </span>

        {/* User Role Badge */}
        {user && (
          <span className="glass-pill font-tele hidden sm:inline text-xs font-bold uppercase tracking-wider px-2.5 py-1 text-emerald-800 dark:text-emerald-200 bg-emerald-500/10 border-emerald-500/30">
            {tx(user.role)}
          </span>
        )}

        {/* Theme Toggle Button */}
        <button
          onClick={toggleTheme}
          aria-label={tx('Toggle theme')}
          className="glass-pill glass-interactive flex items-center justify-center w-11 h-11 sm:w-9 sm:h-9 text-neutral-600 dark:text-neutral-300 cursor-pointer"
        >
          <span key={theme} className="icon-morph inline-flex">{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</span>
        </button>

        {/* Menu button (drawer) below xl */}
        {onOpenMenu && (
          <button
            onClick={onOpenMenu}
            aria-label={tx('Open menu')}
            className="xl:hidden glass-pill glass-interactive flex items-center justify-center w-11 h-11 text-neutral-700 dark:text-neutral-200 cursor-pointer"
          >
            <Menu size={18} />
          </button>
        )}
      </div>
    </div>
  )
}

export default Topbar
