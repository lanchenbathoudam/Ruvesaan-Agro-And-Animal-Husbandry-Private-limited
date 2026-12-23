import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  ClipboardList,
  CornerDownLeft,
  FileSpreadsheet,
  LayoutDashboard,
  LineChart,
  Milk,
  Receipt,
  Search,
  Settings,
  Sparkles,
  Store,
  Truck,
  Wallet,
  X,
} from 'lucide-react'
import { useFarm } from '../context/FarmContext'
import { useScrollLock } from '../hooks/useScrollLock'
import CowIcon from './CowIcon'
import { useI18n } from '../context/I18nContext'

type IconType = React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>

interface SearchItem {
  id: string
  group: 'Pages' | 'Cows'
  label: string
  hint: string
  to: string
  icon: IconType
  chip: string
  keywords: string
  state?: unknown
}

/** Every page in the app, with the words people actually type to find it. */
const PAGES: SearchItem[] = [
  { id: 'dashboard', group: 'Pages', label: 'Dashboard', hint: 'Farm overview', to: '/dashboard', icon: LayoutDashboard, chip: 'icon-chip-emerald', keywords: 'home overview farm operations stats today' },
  { id: 'cows', group: 'Pages', label: 'Cows Register', hint: 'Herd and animals', to: '/cows', icon: CowIcon, chip: 'icon-chip-sky', keywords: 'cow cattle herd animals breed register add' },
  { id: 'milk-entry', group: 'Pages', label: 'Milking Session', hint: 'Record milk', to: '/milk-entry', icon: Milk, chip: 'icon-chip-blue', keywords: 'milk entry record capture morning evening litres new session' },
  { id: 'records', group: 'Pages', label: 'Milk Records', hint: 'Past sessions', to: '/records', icon: ClipboardList, chip: 'icon-chip-emerald', keywords: 'history historical log yield production records' },
  { id: 'analytics', group: 'Pages', label: 'Analytics', hint: 'Trends and yields', to: '/analytics', icon: LineChart, chip: 'icon-chip-sky', keywords: 'charts graphs trends production curve insights' },
  { id: 'supply', group: 'Pages', label: 'Wholesale Supply', hint: 'Buyer dispatch', to: '/supply', icon: Truck, chip: 'icon-chip-blue', keywords: 'wholesale buyer dispatch delivery sell dairy' },
  { id: 'payments', group: 'Pages', label: 'Payments Ledger', hint: 'Money and dues', to: '/payments', icon: Wallet, chip: 'icon-chip-emerald', keywords: 'payment ledger finance money balance due paid income' },
  { id: 'store', group: 'Pages', label: 'Farm Store', hint: 'Shop and sales', to: '/store', icon: Store, chip: 'icon-chip-sky', keywords: 'shop store products sales sell buy catalogue inventory stock' },
  { id: 'expenses', group: 'Pages', label: 'Expenses', hint: 'Farm costs', to: '/expenses', icon: Receipt, chip: 'icon-chip-blue', keywords: 'expense cost spending bills feed vet salary' },
  { id: 'expenses-ai', group: 'Pages', label: 'Expense Insights', hint: 'AI spending analysis', to: '/expenses/ai', icon: Sparkles, chip: 'icon-chip-sky', keywords: 'expenses ai insights analysis savings smart' },
  { id: 'reports', group: 'Pages', label: 'Reports', hint: 'Export and download', to: '/reports', icon: FileSpreadsheet, chip: 'icon-chip-emerald', keywords: 'report export excel pdf download print summary' },
  { id: 'assistant', group: 'Pages', label: 'AI Assistant', hint: 'Ask about your farm', to: '/assistant', icon: Sparkles, chip: 'icon-chip-blue', keywords: 'ai assistant chat ask help bot question' },
  { id: 'settings', group: 'Pages', label: 'Settings', hint: 'Farm settings and sync', to: '/settings', icon: Settings, chip: 'icon-chip-sky', keywords: 'settings sync cache rate price unit account profile' },
]

const MAX_PAGES = 8
const MAX_COWS = 5

/** Higher is better; -1 means "does not match". Every typed word must appear somewhere. */
function score(item: SearchItem, query: string): number {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  const label = item.label.toLowerCase()
  const hay = `${label} ${item.hint} ${item.keywords}`.toLowerCase()
  if (!tokens.every(t => hay.includes(t))) return -1
  const labelWords = label.split(/[\s/·-]+/)
  const hayWords = hay.split(/[\s/·-]+/)
  let s = 0
  for (const t of tokens) {
    if (label.startsWith(t)) s += 100
    else if (labelWords.some(w => w.startsWith(t))) s += 60
    else if (label.includes(t)) s += 40
    else if (hayWords.some(w => w.startsWith(t))) s += 20
    else s += 5
  }
  return s
}

const isTypingTarget = (el: EventTarget | null) => {
  const n = el as HTMLElement | null
  if (!n || !n.tagName) return false
  return n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT' || n.isContentEditable
}

export const GlobalSearch: React.FC = () => {
  const { tx } = useI18n()
  const navigate = useNavigate()
  const { cows } = useFarm()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useScrollLock(open)

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || '')

  const openSearch = () => {
    setQuery('')
    setActive(0)
    setOpen(true)
  }
  const closeSearch = () => setOpen(false)

  // Ctrl/Cmd + K toggles, "/" opens (unless you are typing somewhere)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(o => {
          if (!o) {
            setQuery('')
            setActive(0)
          }
          return !o
        })
      } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTypingTarget(e.target)) {
        e.preventDefault()
        setQuery('')
        setActive(0)
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const cowItems = useMemo<SearchItem[]>(
    () =>
      cows.map(c => ({
        id: `cow-${c.id}`,
        group: 'Cows' as const,
        label: c.display_name,
        hint: `${c.cow_code} · ${c.breed}`,
        to: '/cows',
        icon: CowIcon,
        chip: 'icon-chip-amber',
        keywords: `${c.cow_code} ${c.breed} ${c.status}`,
        state: { search: c.cow_code },
      })),
    [cows],
  )

  const results = useMemo<SearchItem[]>(() => {
    const q = query.trim()
    if (!q) return PAGES
    const rank = (items: SearchItem[], max: number) =>
      items
        .map((item, i) => ({ item, s: score(item, q), i }))
        .filter(r => r.s >= 0)
        .sort((a, b) => b.s - a.s || a.i - b.i)
        .slice(0, max)
        .map(r => r.item)
    return [...rank(PAGES, MAX_PAGES), ...rank(cowItems, MAX_COWS)]
  }, [query, cowItems])

  // Keep the highlighted row in range and visible
  const activeIndex = Math.min(active, Math.max(results.length - 1, 0))
  useEffect(() => {
    if (!open) return
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, open, results])

  const go = (item: SearchItem) => {
    setOpen(false)
    navigate(item.to, item.state ? { state: item.state } : undefined)
  }

  const onInputKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive(results.length ? (activeIndex + 1) % results.length : 0)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(results.length ? (activeIndex - 1 + results.length) % results.length : 0)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (results[activeIndex]) go(results[activeIndex])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      closeSearch()
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openSearch}
        aria-label="Search pages and cows"
        aria-keyshortcuts="Control+K Meta+K"
        className="glass-pill glass-interactive flex h-11 w-11 items-center justify-center gap-2 text-neutral-600 dark:text-neutral-300 cursor-pointer sm:h-9 sm:w-auto sm:min-w-9 sm:px-3 lg:w-72 lg:justify-start xl:w-80"
      >
        <Search size={16} />
        <span className="hidden text-sm font-medium lg:inline">{tx('Search')}</span>
        <kbd className="font-tele ml-auto hidden rounded-md bg-black/5 px-1.5 py-0.5 text-[10px] font-bold text-neutral-500 dark:bg-white/10 dark:text-neutral-400 lg:inline">
          {isMac ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>

      {open &&
        createPortal(
          <div
            className="app-shell fixed inset-0 z-[100] flex items-start justify-center bg-black/30 px-3 pt-[max(1rem,10vh)] backdrop-blur-sm"
            onMouseDown={closeSearch}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Search"
              onMouseDown={e => e.stopPropagation()}
              className="glass-strong flex max-h-[80dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl"
            >
              <div className="flex items-center gap-3 border-b border-black/5 px-4 py-3 dark:border-white/10">
                <Search size={18} className="shrink-0 text-neutral-500" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={e => {
                    setQuery(e.target.value)
                    setActive(0)
                  }}
                  onKeyDown={onInputKey}
                  role="combobox"
                  aria-expanded="true"
                  aria-controls="global-search-list"
                  aria-activedescendant={results.length ? `global-search-opt-${activeIndex}` : undefined}
                  aria-autocomplete="list"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Search pages, shop, expenses, cows…"
                  className="min-w-0 flex-1 bg-transparent text-[15px] text-neutral-900 outline-none focus-visible:!outline-none placeholder:text-neutral-400 dark:text-white"
                />
                <button
                  type="button"
                  onClick={closeSearch}
                  aria-label="Close search"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div ref={listRef} id="global-search-list" role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto p-2">
                {results.length === 0 && (
                  <p className="px-3 py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    Nothing found for “{query.trim()}”. Try “shop”, “expenses” or a cow’s name.
                  </p>
                )}
                {results.map((item, idx) => {
                  const Icon = item.icon
                  const isActive = idx === activeIndex
                  const showHeading = idx === 0 || results[idx - 1].group !== item.group
                  return (
                    <React.Fragment key={item.id}>
                      {showHeading && (
                        <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                          {item.group}
                        </p>
                      )}
                      <button
                        type="button"
                        role="option"
                        id={`global-search-opt-${idx}`}
                        data-idx={idx}
                        aria-selected={isActive}
                        onMouseMove={() => setActive(idx)}
                        onClick={() => go(item)}
                        className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                          isActive ? 'bg-sky-500/15 dark:bg-white/10' : 'hover:bg-black/5 dark:hover:bg-white/5'
                        }`}
                      >
                        <span className={`icon-chip ${item.chip} !h-9 !w-9 !rounded-xl`}>
                          <Icon size={16} strokeWidth={2.1} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-neutral-900 dark:text-white">{item.label}</span>
                          <span className="block truncate text-xs text-neutral-500 dark:text-neutral-400">{item.hint}</span>
                        </span>
                        {isActive && <CornerDownLeft size={14} className="shrink-0 text-neutral-400" />}
                      </button>
                    </React.Fragment>
                  )
                })}
              </div>

              <div className="hidden items-center gap-4 border-t border-black/5 px-4 py-2 text-[11px] text-neutral-500 dark:border-white/10 dark:text-neutral-400 sm:flex">
                <span>↑ ↓ to move</span>
                <span>Enter to open</span>
                <span>Esc to close</span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

export default GlobalSearch
