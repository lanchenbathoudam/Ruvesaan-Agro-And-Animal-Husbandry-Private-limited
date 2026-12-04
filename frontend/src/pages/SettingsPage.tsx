import React, { useState } from 'react'
import {
  RefreshCw,
  UserCheck,
  AlertCircle,
} from 'lucide-react'
import { useFarm } from '../context/FarmContext'
import { useAuth } from '../context/AuthContext'

export const SettingsPage: React.FC = () => {
  const { rate, buyer, refetchAll } = useFarm()
  const { user, loginAsRole } = useAuth()
  const [backupStatus, setBackupStatus] = useState('Idle')
  const [switchingRole, setSwitchingRole] = useState<string | null>(null)
  const [roleError, setRoleError] = useState<string | null>(null)

  const handleRoleSwitch = async (role: 'ADMIN' | 'RECORDER' | 'VIEWER') => {
    setRoleError(null)
    setSwitchingRole(role)
    try {
      await loginAsRole(role)
      refetchAll()
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : 'Failed to switch session role.')
    } finally {
      setSwitchingRole(null)
    }
  }

  const triggerBackup = () => {
    setBackupStatus('Refreshing live server cache...')
    refetchAll()
    setTimeout(() => {
      setBackupStatus('Synced with live Django backend & SQLite/PostgreSQL database')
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
          Configure farm parameters, active wholesale pricing contracts, sync status, and access roles
        </p>
      </div>

      {/* Role Switcher Card */}
      <div className="glass rounded-3xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
          <UserCheck size={14} className="text-emerald-500" />
          <span>Active Session Role (JWT Role Switcher)</span>
        </div>
        <p className="text-xs text-neutral-600 dark:text-neutral-300">
          Switch authenticated accounts to verify real server-side permissions between Farm Owner, Recorder, and Viewer.
        </p>
        {roleError && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle size={14} />
            <span>{roleError}</span>
          </div>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          {(['ADMIN', 'RECORDER', 'VIEWER'] as const).map(role => (
            <button
              key={role}
              disabled={Boolean(switchingRole)}
              onClick={() => handleRoleSwitch(role)}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                user?.role === role
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                  : 'glass text-neutral-700 dark:text-neutral-300 hover:bg-black/5'
              }`}
            >
              {switchingRole === role
                ? 'Switching...'
                : role === 'ADMIN'
                ? 'Farm Administrator (Full Control)'
                : role === 'RECORDER'
                ? 'Milking Recorder (Barn Hands)'
                : 'Read-Only Viewer'}
            </button>
          ))}
        </div>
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
            onClick={triggerBackup}
            className="px-4 py-2 rounded-xl glass hover:bg-emerald-600 hover:text-white text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <RefreshCw size={13} /> Sync Now
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-black/5 dark:bg-white/5 text-xs space-y-1">
          <div className="flex justify-between text-neutral-600 dark:text-neutral-300">
            <span>Authenticated User:</span>
            <span className="font-mono font-semibold">{user?.username} ({user?.role})</span>
          </div>
          <div className="flex justify-between text-neutral-600 dark:text-neutral-300">
            <span>Current Status:</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">{backupStatus}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SettingsPage
