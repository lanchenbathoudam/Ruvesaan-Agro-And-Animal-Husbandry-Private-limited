import React, { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Sunrise,
  Sunset,
  Calendar,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { useFarm } from '../context/FarmContext'
import { useAuth } from '../context/AuthContext'
import { extractApiError } from '../services/api'
import { MilkingSession } from '../types'
import HerdTotalsCard from '../components/HerdTotalsCard'
import { todayLocalISO } from '../utils/format'

export const MilkEntryPage: React.FC = () => {
  const { cows, records, limits, recordMilkingSession } = useFarm()
  const { user } = useAuth()
  const canWrite = user?.role === 'ADMIN' || user?.role === 'RECORDER'
  const navigate = useNavigate()

  const [date, setDate] = useState(todayLocalISO())
  const [session, setSession] = useState<MilkingSession>(() => {
    return new Date().getHours() < 14 ? 'MORNING' : 'EVENING'
  })
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showPerCow, setShowPerCow] = useState(false)

  const draftKey = `${date}|${session}`
  const [draft, setDraft] = useState<{ key: string; values: Record<number, string> }>({
    key: draftKey,
    values: {},
  })

  // Derive inputs from existing DB records for selected (date, session) overlaid with user edits
  const yieldInputs = useMemo(() => {
    const existing = records.filter(r => r.production_date === date && r.session === session)
    const map: Record<number, string> = {}
    cows.forEach(c => {
      const found = existing.find(r => r.cow_id === c.id)
      map[c.id] = found !== undefined ? String(found.quantity_litres) : ''
    })
    if (draft.key === draftKey) {
      return { ...map, ...draft.values }
    }
    return map
  }, [date, session, records, cows, draft, draftKey])

  const setYieldInputs = (next: Record<number, string> | ((prev: Record<number, string>) => Record<number, string>)) => {
    setDraft(prev => {
      const base = prev.key === draftKey ? prev.values : {}
      const values = typeof next === 'function' ? next(base) : next
      return { key: draftKey, values }
    })
  }

  const handleInputChange = (cowId: number, val: string) => {
    if (val === '' || /^\d*\.?\d{0,2}$/.test(val)) {
      setYieldInputs(prev => ({ ...prev, [cowId]: val }))
    }
  }

  const activeCows = useMemo(() => cows.filter(c => c.status === 'ACTIVE'), [cows])

  const liveTotalLitres = useMemo(() => {
    return activeCows.reduce((sum, cow) => {
      const num = parseFloat(yieldInputs[cow.id] || '')
      return sum + (isNaN(num) ? 0 : num)
    }, 0)
  }, [yieldInputs, activeCows])

  const enteredCount = useMemo(() => {
    return activeCows.filter(cow => {
      const raw = yieldInputs[cow.id]
      return raw !== undefined && raw !== '' && !isNaN(parseFloat(raw))
    }).length
  }, [yieldInputs, activeCows])

  const missingCount = Math.max(0, activeCows.length - enteredCount)

  // Daily combined totals for selected date (opposite session from DB + current session live total)
  const otherSessionTotal = useMemo(() => {
    const otherSession = session === 'MORNING' ? 'EVENING' : 'MORNING'
    return records
      .filter(r => r.production_date === date && r.session === otherSession)
      .reduce((sum, r) => sum + r.quantity_litres, 0)
  }, [records, date, session])

  const dailyProjectedTotal = liveTotalLitres + otherSessionTotal

  // Per-cow totals already saved in the database for the selected date
  const perCowSaved = useMemo(() => {
    const sum = (sess: MilkingSession) =>
      records
        .filter(r => r.production_date === date && r.session === sess)
        .reduce((t, r) => t + r.quantity_litres, 0)
    return { MORNING: sum('MORNING'), EVENING: sum('EVENING') }
  }, [records, date])

  const hasOverLimit = useMemo(() => {
    return activeCows.some(cow => {
      const val = parseFloat(yieldInputs[cow.id] || '')
      return !isNaN(val) && (val < limits.min_session_litres || val > limits.max_session_litres)
    })
  }, [yieldInputs, activeCows, limits])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canWrite) return
    setErrorMessage(null)

    const entries = activeCows
      .filter(cow => yieldInputs[cow.id] !== undefined && yieldInputs[cow.id] !== '')
      .map(cow => ({
        cowId: cow.id,
        litres: parseFloat(yieldInputs[cow.id]),
      }))

    if (entries.length === 0) {
      setErrorMessage('Enter milk yield for at least one active cow before submitting.')
      return
    }

    const invalidEntry = entries.find(
      item => isNaN(item.litres) || item.litres < limits.min_session_litres || item.litres > limits.max_session_litres
    )
    if (invalidEntry) {
      setErrorMessage(
        `All quantities must be between ${limits.min_session_litres.toFixed(2)} L and ${limits.max_session_litres.toFixed(2)} L.`
      )
      return
    }

    setIsSubmitting(true)
    try {
      await recordMilkingSession(date, session, entries)
      setSuccessMessage(
        `Saved ${session.toLowerCase()} session for ${date}: ${liveTotalLitres.toFixed(2)} L (${entries.length} cows recorded${missingCount > 0 ? `, ${missingCount} left missing` : ''}).`
      )

      setTimeout(() => {
        setSuccessMessage(null)
        navigate('/records')
      }, 1500)
    } catch (err) {
      setErrorMessage(extractApiError(err, 'Failed to submit milking session.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleQuickFillAverage = () => {
    const map: Record<number, string> = {}
    activeCows.forEach(cow => {
      const half = cow.last_yield ? (cow.last_yield * 0.5).toFixed(1) : '6.0'
      map[cow.id] = half
    })
    setYieldInputs(map)
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
          Milking Session Data Capture
        </h2>
        <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5">
          Enter the whole-herd morning and evening milk for the day. Per-cow litres are optional.
        </p>
      </div>

      {successMessage && (
        <div className="p-4 rounded-2xl glass border border-emerald-500/50 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 flex items-center gap-3 animate-in fade-in">
          <CheckCircle2 size={20} className="text-emerald-500 shrink-0" />
          <p className="text-xs font-semibold">{successMessage}</p>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-2xl glass border border-rose-500/50 bg-rose-500/10 text-rose-800 dark:text-rose-200 flex items-center gap-3">
          <AlertCircle size={20} className="text-rose-500 shrink-0" />
          <p className="text-xs font-semibold">{errorMessage}</p>
        </div>
      )}

      {!canWrite && (
        <div className="p-4 rounded-2xl glass border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 flex items-center gap-3">
          <AlertCircle size={18} className="text-amber-500 shrink-0" />
          <p className="text-xs font-semibold">Read-only viewer role active. Switch to Recorder or Admin to submit milk sessions.</p>
        </div>
      )}

      {/* Control Strip: Date, Session Toggle, Live Running Total */}
      <div className={`glass rounded-3xl p-5 grid grid-cols-1 gap-4 items-center ${showPerCow ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
        {/* Date Selector */}
        <div>
          <label htmlFor="milking-date" className="block text-mini font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
            <Calendar size={13} />
            Milking Date
          </label>
          <input
            id="milking-date"
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-2xl glass text-xs font-semibold text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
          />
        </div>

        {/* Session Toggle */}
        <div>
          <label className="block text-mini font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1.5">
            Milking Session
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSession('MORNING')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                session === 'MORNING'
                  ? 'bg-amber-500 text-white shadow-md shadow-amber-500/30'
                  : 'glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5'
              }`}
            >
              <Sunrise size={16} />
              Morning
            </button>
            <button
              type="button"
              onClick={() => setSession('EVENING')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                session === 'EVENING'
                  ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                  : 'glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5'
              }`}
            >
              <Sunset size={16} />
              Evening
            </button>
          </div>
        </div>

        {showPerCow && (
          <>
        {/* Live Running Total Badge */}
        <div className="flex flex-col justify-center items-start md:items-end p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
          <span className="text-micro font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            Session Total / Daily Projected
          </span>
          <span className="text-2xl sm:text-3xl font-black text-emerald-700 dark:text-emerald-300">
            {liveTotalLitres.toFixed(1)} <span className="text-xs font-semibold">/ {dailyProjectedTotal.toFixed(1)} L</span>
          </span>
          <span className="text-mini text-neutral-500 dark:text-neutral-400">
            {enteredCount} logged · <span className={missingCount > 0 ? 'text-amber-600 dark:text-amber-400 font-semibold' : ''}>{missingCount} missing</span>
          </span>
        </div>
          </>
        )}
      </div>

      {/* Whole-herd morning / evening totals */}
      <HerdTotalsCard date={date} canWrite={canWrite} perCowSaved={perCowSaved} session={session} />

      {/* Optional per-cow breakdown */}
      <button
        type="button"
        onClick={() => setShowPerCow(v => !v)}
        aria-expanded={showPerCow}
        className="w-full glass rounded-3xl px-5 py-4 flex items-center justify-between text-left cursor-pointer"
      >
        <span>
          <span className="block text-sm font-bold text-neutral-900 dark:text-white">
            Per-cow breakdown <span className="font-medium text-neutral-500 dark:text-neutral-400">(optional)</span>
          </span>
          <span className="block text-xs text-neutral-600 dark:text-neutral-400">
            Record litres for each cow only when you want cow-wise history.
          </span>
        </span>
        {showPerCow ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
      </button>

      {showPerCow && (
      <form onSubmit={handleSubmit} className="glass rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-black/5 dark:border-white/10">
          <div>
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
              Cows in Active Milking ({activeCows.length})
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Valid range: 0.00 L – {limits.max_session_litres.toFixed(0)} L (warning above {limits.warning_session_litres.toFixed(0)} L).
            </p>
          </div>
          <button
            type="button"
            onClick={handleQuickFillAverage}
            className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw size={13} /> Quick Fill Averages
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {activeCows.map(cow => {
            const val = yieldInputs[cow.id] ?? ''
            const isBlank = val === ''
            const num = parseFloat(val)
            const isZero = !isBlank && !isNaN(num) && num === 0
            const isOverMax = !isBlank && !isNaN(num) && num > limits.max_session_litres
            const isHighWarning = !isBlank && !isNaN(num) && num > limits.warning_session_litres && !isOverMax

            return (
              <div
                key={cow.id}
                className={`p-3.5 rounded-2xl glass flex flex-col justify-between gap-2 border transition-colors ${
                  isOverMax
                    ? 'border-rose-500/80 bg-rose-500/5'
                    : isBlank
                    ? 'border-amber-500/40'
                    : 'border-white/60 dark:border-white/10 focus-within:border-emerald-500/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-neutral-900 dark:text-white">
                      {cow.display_name}
                    </h4>
                    <span className="text-micro text-neutral-500 dark:text-neutral-400 font-mono">
                      {cow.cow_code} · {cow.breed.split(' ')[0]}
                    </span>
                  </div>
                  {isBlank ? (
                    <span className="text-micro font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      Missing
                    </span>
                  ) : isZero ? (
                    <span className="text-micro font-bold px-2 py-0.5 rounded-full bg-neutral-500/15 text-neutral-600 dark:text-neutral-300">
                      Zero (0 L)
                    </span>
                  ) : (
                    <span className="text-micro font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Logged
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Missing"
                      value={val}
                      onChange={e => handleInputChange(cow.id, e.target.value)}
                      className="w-full min-h-12 text-right pr-8 pl-3 py-2 rounded-xl glass font-bold text-base text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400 pointer-events-none">
                      L
                    </span>
                  </div>
                  <button
                    type="button"
                    title="Record explicit 0.00 L yield"
                    aria-label="Record explicit 0.00 litre yield"
                    onClick={() => handleInputChange(cow.id, '0')}
                    className="min-h-12 min-w-12 px-2.5 py-2 rounded-xl glass hover:bg-neutral-500/15 text-mini font-bold text-neutral-600 dark:text-neutral-300 cursor-pointer shrink-0"
                  >
                    0 L
                  </button>
                </div>

                {isOverMax && (
                  <span className="text-micro text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                    <AlertCircle size={11} /> Exceeds max limit ({limits.max_session_litres} L)
                  </span>
                )}
                {isHighWarning && (
                  <span className="text-micro text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                    <AlertCircle size={11} /> Above high-yield threshold ({limits.warning_session_litres} L)
                  </span>
                )}
              </div>
            )
          })}
        </div>

        {/* Resting Cows Notice */}
        <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/5 text-xs text-neutral-500 dark:text-neutral-400 flex items-center justify-between">
          <span>
            {cows.filter(c => c.status !== 'ACTIVE').length} cows currently dry, sick, or inactive (excluded from milking session).
          </span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            Atomic Transaction Protection
          </span>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/5 dark:border-white/10">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="px-5 py-2.5 rounded-2xl glass text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-black/5 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canWrite || isSubmitting || hasOverLimit}
            className="px-6 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-lg shadow-emerald-600/30 transition-all hover:-translate-y-0.5 cursor-pointer flex items-center gap-2"
          >
            <Sparkles size={15} />
            <span>
              {isSubmitting
                ? 'Saving Session...'
                : `Submit ${session.toLowerCase()} Session (${liveTotalLitres.toFixed(1)} L)`}
            </span>
          </button>
        </div>
      </form>
      )}
    </div>
  )
}

export default MilkEntryPage
