import React, { useState } from 'react'
import { RefreshCw, UserCheck, ShieldCheck } from 'lucide-react'
import { useFarm } from '../context/FarmContext'
import { useAuth } from '../context/AuthContext'

export const SettingsPage: React.FC = () => {
  const { rate, buyer, refetchAll } = useFarm()
  const { user } = useAuth()
  const [syncStatus, setSyncStatus] = useState('Idle')
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.username || 'Guest'
  const roleLabel =
    user?.role === 'ADMIN' ? 'Farm Administrator' : user?.role === 'RECORDER' ? 'Milking Recorder' : 'Read-Only Viewer'
  const roleAccess =
    user?.role === 'ADMIN'
      ? 'Full control: manage cows, milk records, wholesale supply, payments, contract pricing and reports.'
      : user?.role === 'RECORDER'
      ? 'Can add and edit cows, milk, supply and payment records. Cannot change the contract rate.'
      : 'Read-only access to dashboards, records and reports.'

  const triggerCacheRefresh = () => {
    setSyncStatus('Refreshing live API cache...')
    refetchAll()
    setTimeout(() => {
      setSyncStatus('Client cache refreshed from Django API (server backups run in Phase 8)')
    }, 800)
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
          Farm System Settings
        </h2>
        <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5">
          Your signed-in account, farm parameters, active wholesale pricing and sync status
        </p>
      </div>

      {/* Signed-in Account */}
      <div className="glass rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
          <UserCheck size={14} className="text-emerald-500" />
          <span>Signed-in Account</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl icon-chip icon-chip-emerald text-xl font-black shrink-0">
            {fullName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-neutral-900 dark:text-white truncate">{fullName}</h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
              <ShieldCheck size={12} /> {roleLabel}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/5">
            <span className="text-neutral-400 block text-[10px] uppercase font-medium">Username</span>
            <span className="font-semibold text-neutral-900 dark:text-white break-all">{user?.username}</span>
          </div>
          <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/5">
            <span className="text-neutral-400 block text-[10px] uppercase font-medium">Email</span>
            <span className="font-semibold text-neutral-900 dark:text-white break-all">{user?.email || 'Not provided'}</span>
          </div>
          <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/5">
            <span className="text-neutral-400 block text-[10px] uppercase font-medium">Role</span>
            <span className="font-semibold text-neutral-900 dark:text-white break-all">{user?.role}</span>
          </div>
          <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/5">
            <span className="text-neutral-400 block text-[10px] uppercase font-medium">Account ID</span>
            <span className="font-semibold text-neutral-900 dark:text-white break-all">{user?.id}</span>
          </div>
        </div>

        <p className="text-xs text-neutral-600 dark:text-neutral-300">{roleAccess}</p>
      </div>

      {/* Pricing & Units */}
      <div className="glass rounded-3xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
          Operational Parameters & Units
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">
              Measurement Unit
            </label>
            <input
              type="text"
              disabled
              value="Litres (L) — 2 Decimal Precision"
              className="w-full px-3 py-2 rounded-xl glass bg-black/5 dark:bg-white/5 text-neutral-500 cursor-not-allowed"
            />
          </div>

          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">
              Active Wholesale Price ({buyer.name})
            </label>
            <input
              type="text"
              disabled
              value={`₹${rate.rate_per_litre.toFixed(2)} / Litre`}
              className="w-full px-3 py-2 rounded-xl glass bg-black/5 dark:bg-white/5 text-neutral-500 cursor-not-allowed"
            />
          </div>
        </div>
      </div>

      {/* Database & Sync */}
      <div className="glass rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
              API Sync & Data Integrity
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Connected to Django REST Framework backend with TanStack Query cache invalidation
            </p>
          </div>
          <button
            onClick={triggerCacheRefresh}
            className="px-4 py-2 rounded-xl glass hover:bg-emerald-600 hover:text-white text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <RefreshCw size={13} /> Refresh Cache
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-black/5 dark:bg-white/5 text-xs space-y-1">
          <div className="flex justify-between text-neutral-600 dark:text-neutral-300">
            <span>Authenticated User:</span>
            <span className="font-mono font-semibold">{user?.username} ({user?.role})</span>
          </div>
          <div className="flex justify-between text-neutral-600 dark:text-neutral-300">
            <span>Cache Sync Status:</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">{syncStatus}</span>
          </div>
          <div className="flex justify-between text-neutral-500 dark:text-neutral-400">
            <span>Database Backups:</span>
            <span>Managed at server/ops layer (automated backup status planned for Phase 8)</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SettingsPage
