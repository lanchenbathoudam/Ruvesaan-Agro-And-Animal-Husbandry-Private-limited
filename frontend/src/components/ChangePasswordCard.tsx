import React, { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { PASSWORD_RULES, passwordApi, passwordErrorMessage } from '../services/passwordApi'

const inputCls = 'w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none'
const labelCls = 'block text-neutral-600 dark:text-neutral-300 font-semibold mb-1'

export const ChangePasswordCard: React.FC = () => {
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setDone(false)
    if (newPassword !== confirm) {
      setError('The new passwords do not match.')
      return
    }
    setBusy(true)
    try {
      await passwordApi.change(oldPassword, newPassword)
      setOldPassword('')
      setNewPassword('')
      setConfirm('')
      setDone(true)
    } catch (err) {
      setError(passwordErrorMessage(err, 'Could not change the password.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="glass rounded-3xl p-5 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
          <KeyRound size={14} /> Change password
        </h3>
        <p className="text-xs text-neutral-500 dark:text-neutral-400">Other devices signed in to your account will be signed out.</p>
      </div>
      {error && <div role="alert" className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">{error}</div>}
      {done && <div role="status" className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs">Password changed.</div>}
      <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <label htmlFor="cp-old" className={labelCls}>Current password</label>
          <input id="cp-old" type="password" autoComplete="current-password" required value={oldPassword} onChange={e => setOldPassword(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label htmlFor="cp-new" className={labelCls}>New password</label>
          <input id="cp-new" type="password" autoComplete="new-password" required value={newPassword} onChange={e => setNewPassword(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label htmlFor="cp-confirm" className={labelCls}>Confirm new password</label>
          <input id="cp-confirm" type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} className={inputCls} />
        </div>
        <p className="sm:col-span-3 text-neutral-500">{PASSWORD_RULES}</p>
        <div className="sm:col-span-3">
          <button type="submit" disabled={busy || !oldPassword || !newPassword || !confirm} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold disabled:opacity-60 cursor-pointer">
            {busy ? 'Saving...' : 'Change password'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default ChangePasswordCard
