import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound } from 'lucide-react'
import { supplyApi } from '../services/dairyApi'
import { userApi } from '../services/userApi'
import { extractApiError } from '../services/api'
import type { Buyer } from '../types'

/** Admin-only control on the Supply page: choose which Buyer account may see this buyer's own data. */
export const BuyerPortalLink: React.FC<{ buyer: Buyer }> = ({ buyer }) => {
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState('')
  const [error, setError] = useState<string | null>(null)
  const linked = Boolean(buyer.linked_user_id)

  const { data: candidates = [] } = useQuery({
    queryKey: ['users', 'buyer-candidates'],
    queryFn: () => userApi.list({ role: 'BUYER', is_active: 'true' }),
    enabled: !linked,
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['supply'] })
    queryClient.invalidateQueries({ queryKey: ['users', 'buyer-candidates'] })
  }
  const link = useMutation({
    mutationFn: () => supplyApi.linkBuyerUser(buyer.id, Number(selected)),
    onSuccess: () => { setSelected(''); setError(null); refresh() },
    onError: err => setError(extractApiError(err, 'Could not link this account.')),
  })
  const unlink = useMutation({
    mutationFn: () => supplyApi.unlinkBuyerUser(buyer.id),
    onSuccess: () => { setError(null); refresh() },
    onError: err => setError(extractApiError(err, 'Could not unlink this account.')),
  })

  return (
    <div className="space-y-2 pt-2 border-t border-black/5 dark:border-white/10 text-xs" aria-label="Buyer portal login">
      <div className="flex items-center gap-2 font-semibold text-neutral-500 dark:text-neutral-400">
        <KeyRound size={13} className="text-emerald-500" />
        <span>Buyer portal login</span>
      </div>
      {linked ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-neutral-700 dark:text-neutral-200">
            Linked to <b>{buyer.linked_username}</b>
          </span>
          <button
            type="button"
            disabled={unlink.isPending}
            onClick={() => unlink.mutate()}
            className="px-2.5 py-1 rounded-lg glass text-mini font-semibold text-rose-700 dark:text-rose-300 disabled:opacity-60 cursor-pointer"
          >
            {unlink.isPending ? 'Unlinking...' : 'Unlink'}
          </button>
        </div>
      ) : candidates.length === 0 ? (
        <p className="text-neutral-500 dark:text-neutral-400">
          No active Buyer accounts to link. Create one on the Users page with the Buyer role.
        </p>
      ) : (
        <div className="flex items-center gap-2">
          <select
            aria-label="Buyer account to link"
            value={selected}
            onChange={e => setSelected(e.target.value)}
            className="flex-1 min-w-0 px-2 py-1.5 rounded-lg glass text-neutral-900 dark:text-white"
          >
            <option value="">Choose an account...</option>
            {candidates.map(u => (
              <option key={u.id} value={u.id}>{u.username}{u.email ? ` (${u.email})` : ''}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selected || link.isPending}
            onClick={() => link.mutate()}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold disabled:opacity-50 cursor-pointer"
          >
            {link.isPending ? 'Linking...' : 'Link'}
          </button>
        </div>
      )}
      {error && <p role="alert" className="text-rose-700 dark:text-rose-300">{error}</p>}
    </div>
  )
}

export default BuyerPortalLink
