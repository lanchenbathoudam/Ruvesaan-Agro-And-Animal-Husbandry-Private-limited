import React, { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Sunrise, Sunset, Scale, CheckCircle2, AlertCircle } from 'lucide-react'
import { productionApi } from '../services/dairyApi'
import { extractApiError } from '../services/api'
import { useFarm } from '../context/FarmContext'
import { MilkingSession } from '../types'

interface Props {
  date: string
  canWrite: boolean
  /** Sum of per-cow entries already saved for this date, by session (for the difference hint). */
  perCowSaved: Record<MilkingSession, number>
  /** When set, only this session's total is shown. */
  session?: MilkingSession
}

const SESSIONS: { key: MilkingSession; label: string; icon: typeof Sunrise }[] = [
  { key: 'MORNING', label: 'Morning total', icon: Sunrise },
  { key: 'EVENING', label: 'Evening total', icon: Sunset },
]

const NUMBER = /^\d{0,6}(\.\d{0,2})?$/

export const HerdTotalsCard: React.FC<Props> = ({ date, canWrite, perCowSaved, session }) => {
  const queryClient = useQueryClient()
  const { sessionTotals } = useFarm()
  const data = {
    MORNING: sessionTotals.find(t => t.date === date && t.session === 'MORNING')?.litres ?? null,
    EVENING: sessionTotals.find(t => t.date === date && t.session === 'EVENING')?.litres ?? null,
  }
  const dataKey = `${date}|${data.MORNING}|${data.EVENING}`

  const [draft, setDraft] = useState<{ key: string; values: Partial<Record<MilkingSession, string>> }>({
    key: dataKey,
    values: {},
  })
  const [messageState, setMessageState] = useState<{ date: string; kind: 'ok' | 'error'; text: string } | null>(null)

  const inputs: Record<MilkingSession, string> = {
    MORNING: (draft.key === dataKey && draft.values.MORNING !== undefined)
      ? draft.values.MORNING
      : (data.MORNING !== null ? String(data.MORNING) : ''),
    EVENING: (draft.key === dataKey && draft.values.EVENING !== undefined)
      ? draft.values.EVENING
      : (data.EVENING !== null ? String(data.EVENING) : ''),
  }

  const message = messageState && messageState.date === date ? messageState : null
  const setMessage = (next: { kind: 'ok' | 'error'; text: string } | null) =>
    setMessageState(next ? { ...next, date } : null)
  const setInput = (key: MilkingSession, value: string) =>
    setDraft(prev => ({
      key: dataKey,
      values: { ...(prev.key === dataKey ? prev.values : {}), [key]: value },
    }))

  const save = useMutation({
    mutationFn: (vars: { session: MilkingSession; value: string }) =>
      productionApi.setSessionTotal({
        collection_date: date,
        session: vars.session,
        measured_total_litres: vars.value === '' ? null : vars.value,
      }),
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ['production'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
      setMessage({
        kind: 'ok',
        text: vars.value === ''
          ? `${vars.session === 'MORNING' ? 'Morning' : 'Evening'} total cleared.`
          : `${vars.session === 'MORNING' ? 'Morning' : 'Evening'} total saved: ${parseFloat(vars.value).toFixed(2)} L.`,
      })
    },
    onError: err => setMessage({ kind: 'error', text: extractApiError(err, 'Could not save the total.') }),
  })

  const dayTotal = (['MORNING', 'EVENING'] as const).reduce((sum, k) => {
    const n = parseFloat(inputs[k])
    return sum + (isNaN(n) ? 0 : n)
  }, 0)

  return (
    <div className="glass rounded-3xl p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="icon-chip icon-chip-sky shrink-0"><Scale /></div>
        <div>
          <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
            Whole-herd milk total
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Enter the total litres for the whole herd for each session on {date}. This is all you need
            each day. Pick another date above to add or correct an earlier day.
          </p>
        </div>
      </div>

      <div className={`grid grid-cols-1 gap-3 ${session ? '' : 'sm:grid-cols-2'}`}>
        {SESSIONS.filter(s => !session || s.key === session).map(({ key, label, icon: Icon }) => {
          const saved = data[key]
          const raw = inputs[key]
          const dirty = raw !== (saved != null ? String(saved) : '')
          const typed = parseFloat(raw)
          const perCow = perCowSaved[key]
          const diff = !isNaN(typed) && perCow > 0 ? typed - perCow : null
          return (
            <div key={key} className="rounded-2xl p-3.5 space-y-2 bg-white/40 dark:bg-white/5 border border-white/60 dark:border-white/10">
              <label htmlFor={`herd-total-${key}`} className="flex items-center gap-2 text-xs font-bold text-neutral-800 dark:text-neutral-200">
                <Icon size={15} className="text-emerald-500" /> {label}
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    id={`herd-total-${key}`}
                    type="text"
                    inputMode="decimal"
                    placeholder="Not recorded"
                    disabled={!canWrite}
                    value={raw}
                    onChange={e => NUMBER.test(e.target.value) && setInput(key, e.target.value)}
                    className="w-full min-h-12 text-right pr-8 pl-3 py-2 rounded-xl glass font-bold text-base text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 disabled:opacity-60"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400 pointer-events-none">L</span>
                </div>
                <button
                  type="button"
                  disabled={!canWrite || !dirty || save.isPending}
                  onClick={() => save.mutate({ session: key, value: raw })}
                  className="min-h-12 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                >
                  Save
                </button>
              </div>
              <p className="text-mini text-neutral-500 dark:text-neutral-400">
                {perCow > 0
                  ? <>Per-cow entries (optional): <span className="font-semibold">{perCow.toFixed(2)} L</span>
                      {diff !== null && Math.abs(diff) >= 0.005 && (
                        <span className="font-semibold"> · {diff > 0 ? '+' : '−'}{Math.abs(diff).toFixed(2)} L vs total</span>
                      )}</>
                  : saved !== null ? 'Counted in dashboard and reports.' : 'Not recorded for this session.'}
              </p>
            </div>
          )
        })}
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-neutral-600 dark:text-neutral-300">Day total (morning + evening)</span>
        <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">{dayTotal.toFixed(2)} L</span>
      </div>

      {message && (
        <div className={`flex items-center gap-2 text-xs font-semibold ${message.kind === 'ok' ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
          {message.kind === 'ok' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
          {message.text}
        </div>
      )}
    </div>
  )
}

export default HerdTotalsCard
