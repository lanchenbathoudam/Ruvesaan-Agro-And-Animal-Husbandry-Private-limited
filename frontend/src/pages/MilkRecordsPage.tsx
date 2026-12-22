import React, { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Download,
  Sunrise,
  Sunset,
  Edit3,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { useFarm } from '../context/FarmContext'
import { useAuth } from '../context/AuthContext'
import { productionApi } from '../services/dairyApi'
import { extractApiError } from '../services/api'
import { MilkRecord } from '../types'
import Modal from '../components/Modal'
import { todayLocalISO, localISO } from '../utils/format'

export const MilkRecordsPage: React.FC = () => {
  const { records, cows, limits, updateMilkRecord } = useFarm()
  const { user } = useAuth()
  const canWrite = user?.role === 'ADMIN' || user?.role === 'RECORDER'

  const todayISO = todayLocalISO()

  const [filterCow, setFilterCow] = useState<string>('ALL')
  const [filterSession, setFilterSession] = useState<string>('ALL')
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>('')
  const [completenessDate, setCompletenessDate] = useState<string>(todayISO)

  // Correction Modal State
  const [editingRecord, setEditingRecord] = useState<MilkRecord | null>(null)
  const [editLitres, setEditLitres] = useState<string>('')
  const [editReason, setEditReason] = useState<string>('')
  const [editError, setEditError] = useState<string | null>(null)
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false)

  const dailySummaryQuery = useQuery({
    queryKey: ['production', 'daily-summary', completenessDate],
    queryFn: () => productionApi.getDailySummary(completenessDate),
    enabled: Boolean(completenessDate),
  })

  const filteredRecords = useMemo(() => {
    return records
      .filter(r => {
        const matchCow = filterCow === 'ALL' || String(r.cow_id) === filterCow
        const matchSession = filterSession === 'ALL' || r.session === filterSession
        const matchFrom = !dateFrom || r.production_date >= dateFrom
        const matchTo = !dateTo || r.production_date <= dateTo
        return matchCow && matchSession && matchFrom && matchTo
      })
      .sort(
        (a, b) =>
          b.production_date.localeCompare(a.production_date) ||
          (a.session === 'MORNING' ? 1 : -1)
      )
  }, [records, filterCow, filterSession, dateFrom, dateTo])

  const totalFilteredLitres = useMemo(() => {
    return filteredRecords.reduce((sum, r) => sum + r.quantity_litres, 0)
  }, [filteredRecords])

  const applyPresetRange = (preset: 'TODAY' | 'LAST_7' | 'ALL') => {
    if (preset === 'ALL') {
      setDateFrom('')
      setDateTo('')
      return
    }
    if (preset === 'TODAY') {
      setDateFrom(todayISO)
      setDateTo(todayISO)
      setCompletenessDate(todayISO)
      return
    }
    const d = new Date()
    d.setDate(d.getDate() - 6)
    setDateFrom(localISO(d))
    setDateTo(todayISO)
  }

  const openCorrectionModal = (record: MilkRecord) => {
    setEditingRecord(record)
    setEditLitres(record.quantity_litres.toFixed(2))
    setEditReason(record.notes || '')
    setEditError(null)
  }

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingRecord || !canWrite) return
    const qty = parseFloat(editLitres)
    if (isNaN(qty) || qty < limits.min_session_litres || qty > limits.max_session_litres) {
      setEditError(
        `Quantity must be between ${limits.min_session_litres.toFixed(2)} and ${limits.max_session_litres.toFixed(2)} L.`
      )
      return
    }
    if (!editReason.trim()) {
      setEditError('Please enter an audit reason for correcting this historical record.')
      return
    }

    setEditError(null)
    setIsSavingEdit(true)
    try {
      await updateMilkRecord(editingRecord.id, qty, editReason.trim())
      setEditingRecord(null)
    } catch (err) {
      setEditError(extractApiError(err, 'Failed to save record correction.'))
    } finally {
      setIsSavingEdit(false)
    }
  }

  const exportCSV = () => {
    const headers = ['Record ID', 'Date', 'Session', 'Cow Tag', 'Cow Name', 'Yield (Litres)', 'Entered By', 'Notes']
    const rows = filteredRecords.map(r => [
      r.id,
      r.production_date,
      r.session,
      r.cow_code,
      r.cow_name,
      r.quantity_litres.toFixed(2),
      r.entered_by || 'Staff',
      `"${(r.notes || '').replace(/"/g, '""')}"`,
    ])

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `dairytrack_records_${todayISO}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const summary = dailySummaryQuery.data
  const missingMorning = summary?.missing_morning_cows ?? []
  const missingEvening = summary?.missing_evening_cows ?? []

  return (
    <div className="space-y-6">
      {/* Header & Export Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
            Milking Production Records
          </h2>
          <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5">
            Date-range retrieval, missing-entry checks, zero-yield distinction, and audited corrections
          </p>
        </div>
        <button
          onClick={exportCSV}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl glass hover:bg-emerald-600 hover:text-white text-neutral-800 dark:text-neutral-200 text-xs font-semibold transition-all cursor-pointer shadow-sm"
        >
          <Download size={15} />
          <span>Export Filtered CSV</span>
        </button>
      </div>

      {/* Missing-Record Completeness Check Strip */}
      <div className="glass rounded-3xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {missingMorning.length === 0 && missingEvening.length === 0 ? (
              <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
            ) : (
              <AlertTriangle size={18} className="text-amber-500 shrink-0" />
            )}
            <div>
              <h3 className="text-xs font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
                Session Completeness Check ({completenessDate})
              </h3>
              <p className="text-mini text-neutral-500 dark:text-neutral-400">
                Active cows without an entry appear below. Explicit 0.00 L yields are counted as logged.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Completeness check date"
              value={completenessDate}
              onChange={e => setCompletenessDate(e.target.value)}
              className="px-3 py-1.5 rounded-xl glass text-xs text-neutral-900 dark:text-white focus:outline-none"
            />
            {canWrite && (missingMorning.length > 0 || missingEvening.length > 0) && (
              <Link
                to="/milk-entry"
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors"
              >
                Log Missing
              </Link>
            )}
          </div>
        </div>

        {summary && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
            <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/5">
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <Sunrise size={13} /> Morning Missing ({missingMorning.length})
                </span>
                <span className="font-mono font-semibold text-neutral-600 dark:text-neutral-300">
                  Total: {summary.morning_litres} L
                </span>
              </div>
              {missingMorning.length === 0 ? (
                <span className="text-mini text-emerald-600 dark:text-emerald-400">All active cows recorded.</span>
              ) : (
                <p className="text-mini text-neutral-600 dark:text-neutral-300 truncate">
                  {missingMorning.map(c => `${c.cow_code} (${c.display_name})`).join(', ')}
                </p>
              )}
            </div>

            <div className="p-3 rounded-2xl bg-black/5 dark:bg-white/5">
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1">
                  <Sunset size={13} /> Evening Missing ({missingEvening.length})
                </span>
                <span className="font-mono font-semibold text-neutral-600 dark:text-neutral-300">
                  Total: {summary.evening_litres} L
                </span>
              </div>
              {missingEvening.length === 0 ? (
                <span className="text-mini text-emerald-600 dark:text-emerald-400">All active cows recorded.</span>
              ) : (
                <p className="text-mini text-neutral-600 dark:text-neutral-300 truncate">
                  {missingEvening.map(c => `${c.cow_code} (${c.display_name})`).join(', ')}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div className="glass rounded-3xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-mini">
            <span className="font-bold text-neutral-400 uppercase tracking-wider">Quick Range:</span>
            <button
              type="button"
              onClick={() => applyPresetRange('TODAY')}
              className="px-2.5 py-1 rounded-lg glass hover:bg-emerald-500/15 font-semibold text-neutral-700 dark:text-neutral-200 cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => applyPresetRange('LAST_7')}
              className="px-2.5 py-1 rounded-lg glass hover:bg-emerald-500/15 font-semibold text-neutral-700 dark:text-neutral-200 cursor-pointer"
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => applyPresetRange('ALL')}
              className="px-2.5 py-1 rounded-lg glass hover:bg-emerald-500/15 font-semibold text-neutral-700 dark:text-neutral-200 cursor-pointer"
            >
              All History
            </button>
          </div>

          <div className="text-right">
            <span className="text-micro font-bold text-neutral-400 uppercase mr-2">Filtered Total:</span>
            <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
              {totalFilteredLitres.toFixed(2)} L
            </span>
            <span className="text-mini text-neutral-500 ml-2">({filteredRecords.length} records)</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 items-center">
          <div>
            <label htmlFor="records-date-from" className="block text-micro font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
              From Date
            </label>
            <input
              id="records-date-from"
              type="date"
              value={dateFrom}
              onChange={e => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-xs text-neutral-900 dark:text-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="records-date-to" className="block text-micro font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
              To Date
            </label>
            <input
              id="records-date-to"
              type="date"
              value={dateTo}
              onChange={e => setDateTo(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-xs text-neutral-900 dark:text-white focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="records-cow-filter" className="block text-micro font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
              Filter by Cow
            </label>
            <select
              id="records-cow-filter"
              value={filterCow}
              onChange={e => setFilterCow(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-xs text-neutral-900 dark:text-white focus:outline-none"
            >
              <option value="ALL">All Cows in Herd</option>
              {cows.map(c => (
                <option key={c.id} value={c.id}>
                  {c.cow_code} - {c.display_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="records-session-filter" className="block text-micro font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
              Milking Session
            </label>
            <select
              id="records-session-filter"
              value={filterSession}
              onChange={e => setFilterSession(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-xs text-neutral-900 dark:text-white focus:outline-none"
            >
              <option value="ALL">All Sessions (Morning & Evening)</option>
              <option value="MORNING">Morning Only</option>
              <option value="EVENING">Evening Only</option>
            </select>
          </div>
        </div>
      </div>

      {/* Records Table */}
      <div className="glass rounded-3xl p-5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="stack-table w-full text-left text-xs">
            <thead>
              <tr className="border-b border-black/5 dark:border-white/10 text-neutral-400 font-medium pb-3">
                <th className="pb-3">Date</th>
                <th className="pb-3">Session</th>
                <th className="pb-3">Cow Code</th>
                <th className="pb-3">Cow Name</th>
                <th className="pb-3 text-right">Yield (Litres)</th>
                <th className="pb-3 col-lowpri">Notes</th>
                <th className="pb-3 text-right col-lowpri">Recorded By</th>
                {canWrite && <th className="pb-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5">
              {filteredRecords.map(r => (
                <tr key={r.id} className="hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                  <td data-label="Date" className="py-3 font-semibold text-neutral-900 dark:text-white">
                    {r.production_date}
                  </td>
                  <td data-label="Session" className="py-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-mini font-bold ${
                        r.session === 'MORNING'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      }`}
                    >
                      {r.session === 'MORNING' ? <Sunrise size={12} /> : <Sunset size={12} />}
                      {r.session}
                    </span>
                  </td>
                  <td data-label="Cow Code" className="py-3 font-mono font-bold text-neutral-800 dark:text-neutral-200">
                    {r.cow_code}
                  </td>
                  <td data-label="Cow Name" className="py-3 text-neutral-700 dark:text-neutral-300 font-medium">
                    {r.cow_name}
                  </td>
                  <td data-label="Yield (Litres)" className="py-3 text-right">
                    {r.quantity_litres === 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-500/15 text-neutral-600 dark:text-neutral-300 font-bold text-xs">
                        0.00 L · Zero Yield
                      </span>
                    ) : (
                      <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">
                        {r.quantity_litres.toFixed(2)} L
                      </span>
                    )}
                  </td>
                  <td data-label="Notes" className="col-lowpri py-3 text-neutral-500 dark:text-neutral-400 italic max-w-[180px] truncate">
                    {r.notes || '—'}
                  </td>
                  <td data-label="Recorded By" className="col-lowpri py-3 text-right text-neutral-400">
                    <span className="block">{r.entered_by || 'Staff'}</span>
                    {r.created_at && (
                      <span className="block text-micro text-neutral-500">
                        {new Date(r.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                      </span>
                    )}
                  </td>
                  {canWrite && (
                    <td data-label="Action" className="py-3 text-right">
                      <button
                        onClick={() => openCorrectionModal(r)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass hover:bg-emerald-500/15 text-neutral-700 dark:text-neutral-200 font-semibold cursor-pointer"
                      >
                        <Edit3 size={12} /> Correct
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredRecords.length === 0 && (
          <div className="py-12 text-center text-neutral-400 text-sm">
            No production records match the selected date range or cow filters.
          </div>
        )}
      </div>

      {/* Modal: Authorized Record Correction */}
      <Modal
        isOpen={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        title={`Authorized Correction — ${editingRecord?.cow_code} (${editingRecord?.production_date} ${editingRecord?.session})`}
      >
        <form onSubmit={handleSaveCorrection} className="space-y-4 text-xs">
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>
              All historical edits are permanently recorded in the immutable Audit Log with previous value, updated value, and your user ID.
            </span>
          </div>

          {editError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">
              {editError}
            </div>
          )}

          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">
              Corrected Quantity (Litres)
            </label>
            <input
              type="number" inputMode="decimal"
              step="0.01"
              min={limits.min_session_litres}
              max={limits.max_session_litres}
              required
              value={editLitres}
              onChange={e => setEditLitres(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white font-bold text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">
              Reason for Correction (Required for Audit Trail)
            </label>
            <textarea
              rows={3}
              required
              placeholder="e.g. Weighing bucket scale tare offset, typographic entry fix..."
              value={editReason}
              onChange={e => setEditReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setEditingRecord(null)}
              className="px-4 py-2 rounded-xl glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSavingEdit}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold shadow-md shadow-emerald-600/30 cursor-pointer"
            >
              {isSavingEdit ? 'Logging Correction...' : 'Save Audited Correction'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

export default MilkRecordsPage
