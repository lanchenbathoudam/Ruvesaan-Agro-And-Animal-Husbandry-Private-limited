import React, { useEffect, useState } from 'react'
import { RefreshCw, UserCheck, ShieldCheck, Globe } from 'lucide-react'
import { useFarm } from '../context/FarmContext'
import { useAuth } from '../context/AuthContext'
import { useI18n } from '../context/I18nContext'
import { getRoleInfo } from '../utils/roles'
import { apiClient as api } from '../services/api'
import ChangePasswordCard from '../components/ChangePasswordCard'

export const SettingsPage: React.FC = () => {
  const { rate, buyer, refetchAll } = useFarm()
  const { user } = useAuth()
  const { language, setLanguage, t } = useI18n()
  const [syncStatus, setSyncStatus] = useState('Idle')
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.username || 'Guest'
  const { label: roleLabel, access: roleAccess } = getRoleInfo(user?.role)

  const [lastBackup, setLastBackup] = useState('Checking…')
  const isAdmin = user?.role === 'ADMIN'

  useEffect(() => {
    if (!isAdmin) return
    api.get('/ops/backup-status/')
      .then(({ data }) => setLastBackup(data.last_backup ? new Date(data.last_backup).toLocaleString() : 'No backup recorded'))
      .catch(() => setLastBackup('Unavailable'))
  }, [isAdmin])

  const triggerCacheRefresh = () => {
    setSyncStatus('Refreshing live API cache...')
    refetchAll()
    setTimeout(() => {
      setSyncStatus('Client cache refreshed from Django API (server backups run daily)')
    }, 800)
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
          {t('settings.title')}
        </h2>
        <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5">
          Your signed-in account, farm parameters, active wholesale pricing and sync status
        </p>
      </div>

      {isAdmin && (
        <div className="glass rounded-3xl p-5 text-sm text-neutral-900 dark:text-white">
          Last database backup: <span className="font-semibold">{lastBackup}</span>
        </div>
      )}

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
            <span className="inline-flex items-center gap-1 text-mini font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
              <ShieldCheck size={12} /> {roleLabel}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/5">
            <span className="text-neutral-400 block text-micro uppercase font-medium">Username</span>
            <span className="font-semibold text-neutral-900 dark:text-white break-all">{user?.username}</span>
          </div>
          <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/5">
            <span className="text-neutral-400 block text-micro uppercase font-medium">Email</span>
            <span className="font-semibold text-neutral-900 dark:text-white break-all">{user?.email || 'Not provided'}</span>
          </div>
          <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/5">
            <span className="text-neutral-400 block text-micro uppercase font-medium">Role</span>
            <span className="font-semibold text-neutral-900 dark:text-white break-all">{user?.role}</span>
          </div>
          <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/5">
            <span className="text-neutral-400 block text-micro uppercase font-medium">Account ID</span>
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
            <label htmlFor="settings-unit" className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">
              Measurement Unit
            </label>
            <input
              id="settings-unit"
              type="text"
              disabled
              value="Litres (L) — 2 Decimal Precision"
              className="w-full px-3 py-2 rounded-xl glass bg-black/5 dark:bg-white/5 text-neutral-500 cursor-not-allowed"
            />
          </div>

          <div>
            <label htmlFor="settings-price" className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">
              Active Wholesale Price ({buyer.name})
            </label>
            <input
              id="settings-price"
              type="text"
              disabled
              value={`₹${rate.rate_per_litre.toFixed(2)} / Litre`}
              className="w-full px-3 py-2 rounded-xl glass bg-black/5 dark:bg-white/5 text-neutral-500 cursor-not-allowed"
            />
          </div>
        </div>
      </div>

      <ChangePasswordCard />

      {/* Language (English / Hindi) */}
      <div className="glass rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="icon-chip icon-chip-sky shrink-0"><Globe size={16} /></div>
          <div>
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
              {t('settings.language')}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {t('settings.languageHint')}
            </p>
          </div>
        </div>
        <div className="inline-flex rounded-xl glass p-1 shrink-0" role="group" aria-label="Language switcher">
          <button
            type="button"
            aria-pressed={language === 'en'}
            onClick={() => setLanguage('en')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              language === 'en' ? 'bg-emerald-700 text-white' : 'text-neutral-700 dark:text-neutral-300'
            }`}
          >
            English
          </button>
          <button
            type="button"
            aria-pressed={language === 'hi'}
            onClick={() => setLanguage('hi')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              language === 'hi' ? 'bg-emerald-700 text-white' : 'text-neutral-700 dark:text-neutral-300'
            }`}
          >
            हिंदी
          </button>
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
            <span>{isAdmin ? lastBackup : 'Managed at server/ops layer'}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SettingsPage
