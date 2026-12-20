import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react'
import { useFarm } from '../context/FarmContext'
import { reportsApi } from '../services/dairyApi'
import { extractApiError } from '../services/api'
import { todayLocalISO, localISO } from '../utils/format'

export const ReportsPage: React.FC = () => {
  const { cows, rate } = useFarm()
  const [filterCow, setFilterCow] = useState<string>('ALL')
  const [filterSession, setFilterSession] = useState<string>('ALL')
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 29)
    return localISO(d)
  })
  const [dateTo, setDateTo] = useState(() => todayLocalISO())
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [isExporting, setIsExporting] = useState(false)

  const cowParam = filterCow !== 'ALL' ? Number(filterCow) : undefined
  const sessionParam = filterSession !== 'ALL' ? filterSession : undefined

  const reportSummaryQuery = useQuery({
    queryKey: ['reports', 'summary', dateFrom, dateTo, cowParam, sessionParam],
    queryFn: () =>
      reportsApi.summary({
        date_from: dateFrom,
        date_to: dateTo,
        cow: cowParam,
        session: sessionParam,
      }),
  })

  const handleExport = async (kind: 'pdf' | 'excel' | 'production_csv' | 'supply_csv') => {
    setDownloadError(null)
    setIsExporting(true)
    try {
      const params = {
        date_from: dateFrom,
        date_to: dateTo,
        cow: cowParam,
        session: sessionParam,
      }
      if (kind === 'pdf') {
        await reportsApi.downloadPDF(params)
        setDownloadSuccess('Formal PDF report generated and downloaded.')
      } else if (kind === 'excel') {
        await reportsApi.downloadExcel(params)
        setDownloadSuccess('Multi-sheet Excel workbook (.xlsx) downloaded.')
      } else if (kind === 'supply_csv') {
        await reportsApi.downloadSupplyCSV(dateFrom, dateTo)
        setDownloadSuccess('Wholesale supply CSV downloaded.')
      } else {
        await reportsApi.downloadProductionCSV(dateFrom, dateTo)
        setDownloadSuccess('Production records CSV downloaded.')
      }
      setTimeout(() => setDownloadSuccess(null), 3500)
    } catch (err) {
      setDownloadError(extractApiError(err, 'Failed to export report.'))
    } finally {
      setIsExporting(false)
    }
  }

  const summaryData = reportSummaryQuery.data
  const prod = summaryData?.production
  const wholesale = summaryData?.wholesale

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
          Farm Production & Financial Reports
        </h2>
        <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5">
          Server-verified PDF & Excel exports matching your active screen filters and user permissions
        </p>
      </div>

      {downloadSuccess && (
        <div className="p-4 rounded-2xl glass border border-emerald-500/50 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 flex items-center gap-3">
          <CheckCircle2 size={18} className="text-emerald-500" />
          <p className="text-xs font-semibold">{downloadSuccess}</p>
        </div>
      )}

      {downloadError && (
        <div className="p-4 rounded-2xl glass border border-rose-500/50 bg-rose-500/10 text-rose-800 dark:text-rose-200 flex items-center gap-3">
          <AlertCircle size={18} className="text-rose-500" />
          <p className="text-xs font-semibold">{downloadError}</p>
        </div>
      )}

      {/* Report Generator Controls */}
      <div className="glass rounded-3xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
          Configure Export Filters (Screen & Export Parity)
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-micro font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={e => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-micro font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
              End Date
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={e => setDateTo(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-micro font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
              Cow Filter
            </label>
            <select
              value={filterCow}
              onChange={e => setFilterCow(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            >
              <option value="ALL">All Herd Cows</option>
              {cows.map(c => (
                <option key={c.id} value={c.id}>
                  {c.cow_code} - {c.display_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-micro font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
              Session Filter
            </label>
            <select
              value={filterSession}
              onChange={e => setFilterSession(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            >
              <option value="ALL">Morning & Evening</option>
              <option value="MORNING">Morning Only</option>
              <option value="EVENING">Evening Only</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <button
            onClick={() => handleExport('pdf')}
            disabled={isExporting}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-md shadow-emerald-600/30 transition-all flex items-center gap-2 cursor-pointer"
          >
            <Download size={14} /> Download PDF Report
          </button>
          <button
            onClick={() => handleExport('excel')}
            disabled={isExporting}
            className="px-4 py-2.5 rounded-xl glass hover:bg-emerald-500/15 disabled:opacity-60 text-neutral-800 dark:text-neutral-200 text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet size={14} /> Download Excel (.xlsx)
          </button>
          <button
            onClick={() => handleExport('production_csv')}
            disabled={isExporting}
            className="px-4 py-2.5 rounded-xl glass hover:bg-black/5 disabled:opacity-60 text-neutral-700 dark:text-neutral-300 text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            Production CSV
          </button>
          <button
            onClick={() => handleExport('supply_csv')}
            disabled={isExporting}
            className="px-4 py-2.5 rounded-xl glass hover:bg-black/5 disabled:opacity-60 text-neutral-700 dark:text-neutral-300 text-xs font-semibold flex items-center gap-2 cursor-pointer"
          >
            Supply CSV
          </button>
        </div>
      </div>

      {/* Live Preview Paper Card */}
      <div className="glass rounded-3xl p-6 sm:p-8 space-y-6 border border-white/60 dark:border-white/10 shadow-xl">
        <div className="flex items-center justify-between border-b border-black/10 dark:border-white/15 pb-4">
          <div>
            <span className="text-micro font-black tracking-widest uppercase text-emerald-600 dark:text-emerald-400">
              OFFICIAL FARM SUMMARY
            </span>
            <h3 className="text-xl font-black text-neutral-900 dark:text-white">
              Ruvessan Operational Statement
            </h3>
            <p className="text-xs text-neutral-500">
              Period: {dateFrom} to {dateTo}
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs font-mono font-bold text-neutral-900 dark:text-white block">DOC-DT-LIVE</span>
            <span className="text-micro text-neutral-400">Server Calculated Metrics</span>
          </div>
        </div>

        {summaryData?.is_incomplete_period && (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-500" />
            <span>
              <strong>Incomplete Period:</strong> {summaryData.incomplete_reasons.join('; ')}
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs py-2 border-b border-black/5 dark:border-white/10">
          <div>
            <span className="text-neutral-400 block text-micro uppercase font-bold">Total Produced</span>
            <span className="text-base font-black text-neutral-900 dark:text-white">
              {prod?.total_litres ?? '0.00'} L
            </span>
          </div>
          <div>
            <span className="text-neutral-400 block text-micro uppercase font-bold">Avg / Producing Cow</span>
            <span className="text-base font-black text-neutral-900 dark:text-white">
              {prod?.avg_per_producing_cow ?? '0.00'} L
            </span>
          </div>
          <div>
            <span className="text-neutral-400 block text-micro uppercase font-bold">Total Supplied</span>
            <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
              {wholesale?.total_supplied_litres ?? '0.00'} L
            </span>
          </div>
          <div>
            <span className="text-neutral-400 block text-micro uppercase font-bold">Invoiced Value</span>
            <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
              ₹{Number(wholesale?.total_billed_inr ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        <div className="space-y-2 text-xs">
          <h4 className="font-bold text-neutral-800 dark:text-neutral-200">Session & Reconciliation Summary:</h4>
          <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Morning share: {prod?.morning_litres ?? '0.00'} L ({prod?.morning_pct ?? '0.0'}%) ·
            Evening share: {prod?.evening_litres ?? '0.00'} L ({prod?.evening_pct ?? '0.0'}%).
            Retained on farm: {wholesale?.retained_litres ?? '0.00'} L.
            Wholesale rate active at ₹{rate.rate_per_litre.toFixed(2)}/L.
          </p>
        </div>
      </div>
    </div>
  )
}

export default ReportsPage
