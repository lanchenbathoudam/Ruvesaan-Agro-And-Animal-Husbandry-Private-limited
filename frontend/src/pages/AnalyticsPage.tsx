import React, { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useChartAxis } from '../hooks/useMediaQuery'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import {
  Award,
  TrendingUp,
  TrendingDown,
  Milk,
  AlertTriangle,
  Download,
  FileSpreadsheet,
} from 'lucide-react'
import { analyticsApi, reportsApi } from '../services/dairyApi'
import { AnalyticsPeriod } from '../types'
import PillTabs from '../components/PillTabs'

export const AnalyticsPage: React.FC = () => {
  const chart = useChartAxis()
  const [period, setPeriod] = useState<AnalyticsPeriod>('daily')
  const todayISO = new Date().toISOString().split('T')[0]
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const d = new Date()
    d.setDate(d.getDate() - 13)
    return d.toISOString().split('T')[0]
  })
  const [dateTo, setDateTo] = useState<string>(todayISO)
  const [isExporting, setIsExporting] = useState(false)

  const handlePeriodChange = (newPeriod: string) => {
    const p = newPeriod as AnalyticsPeriod
    setPeriod(p)
    const d = new Date()
    const daysMap: Record<AnalyticsPeriod, number> = {
      daily: 13,
      weekly: 55,
      monthly: 179,
      yearly: 364,
    }
    d.setDate(d.getDate() - daysMap[p])
    setDateFrom(d.toISOString().split('T')[0])
    setDateTo(todayISO)
  }

  const analyticsQuery = useQuery({
    queryKey: ['analytics', 'period-summary', period, dateFrom, dateTo],
    queryFn: () =>
      analyticsApi.periodSummary({
        period,
        date_from: dateFrom,
        date_to: dateTo,
      }),
  })

  const data = analyticsQuery.data
  const summary = data?.summary

  const chartData = useMemo(() => {
    return (data?.buckets ?? []).map(b => ({
      label: b.is_incomplete ? `${b.label} *` : b.label,
      Morning: Number(b.morning_litres),
      Evening: Number(b.evening_litres),
      Total: Number(b.total_litres),
    }))
  }, [data])

  const sessionBreakdown = useMemo(() => {
    const m = Number(summary?.morning_litres ?? 0)
    const e = Number(summary?.evening_litres ?? 0)
    return [
      { name: `Morning (${summary?.morning_pct ?? '0.0'}%)`, value: m, color: 'var(--chart-a)' },
      { name: `Evening (${summary?.evening_pct ?? '0.0'}%)`, value: e, color: 'var(--chart-b)' },
    ]
  }, [summary])

  const handleExport = async (type: 'pdf' | 'excel') => {
    setIsExporting(true)
    try {
      if (type === 'pdf') {
        await reportsApi.downloadPDF({ period, date_from: dateFrom, date_to: dateTo })
      } else {
        await reportsApi.downloadExcel({ period, date_from: dateFrom, date_to: dateTo })
      }
    } finally {
      setIsExporting(false)
    }
  }

  const changePct = summary?.period_change_pct !== null && summary?.period_change_pct !== undefined
    ? Number(summary.period_change_pct)
    : null

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
            Production Trends & Yield Analytics
          </h2>
          <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5">
            Daily, weekly, monthly & yearly production summaries with period-over-period comparisons
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PillTabs
            tabs={[
              { key: 'daily', label: 'Daily' },
              { key: 'weekly', label: 'Weekly' },
              { key: 'monthly', label: 'Monthly' },
              { key: 'yearly', label: 'Yearly' },
            ]}
            active={period}
            onChange={handlePeriodChange}
            size="sm"
          />
        </div>
      </div>

      {/* Date Range & Export Filter Bar */}
      <div className="glass rounded-3xl p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="grid grid-cols-2 gap-3 text-xs flex-1 max-w-md">
          <div>
            <label className="block text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
              From Date
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={e => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-1">
              To Date
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={e => setDateTo(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            disabled={isExporting}
            onClick={() => handleExport('pdf')}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Download size={14} /> Export PDF
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => handleExport('excel')}
            className="px-4 py-2 rounded-xl glass hover:bg-black/5 disabled:opacity-60 text-neutral-800 dark:text-neutral-200 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet size={14} /> Export Excel
          </button>
        </div>
      </div>

      {/* Incomplete Period Notice */}
      {data?.is_incomplete_period && (
        <div className="p-4 rounded-2xl glass border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 flex items-start gap-3 text-xs">
          <AlertTriangle size={18} className="text-amber-500 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold uppercase tracking-wider block">Incomplete Period / Missing Data Flag</span>
            <p className="mt-0.5">
              {data.incomplete_reasons.join(' · ')}. Periods marked with <span className="font-bold">*</span> on the chart contain partial or missing sessions.
            </p>
          </div>
        </div>
      )}

      {/* 4 Phase 7 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass rounded-3xl p-5 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Total Period Production</span>
          <p className="text-2xl font-black text-neutral-900 dark:text-white">
            {summary?.total_litres ?? '0.00'} <span className="text-xs font-semibold">L</span>
          </p>
          <div className="flex items-center gap-1 text-xs">
            {changePct === null ? (
              <span className="text-neutral-400">No prior window baseline</span>
            ) : changePct >= 0 ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                <TrendingUp size={13} /> +{changePct}% vs prior period
              </span>
            ) : (
              <span className="text-rose-600 dark:text-rose-400 font-semibold inline-flex items-center gap-1">
                <TrendingDown size={13} /> {changePct}% vs prior period
              </span>
            )}
          </div>
        </div>

        <div className="glass rounded-3xl p-5 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Average per Producing Cow</span>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
            {summary?.avg_per_producing_cow ?? '0.00'} <span className="text-xs font-semibold">L</span>
          </p>
          <p className="text-xs text-neutral-500">
            Across {summary?.producing_cows_count ?? 0} producing cows
          </p>
        </div>

        <div className="glass rounded-3xl p-5 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Highest Yielding Day</span>
          <p className="text-2xl font-black text-amber-600 dark:text-amber-400">
            {summary?.highest_day ? `${summary.highest_day.total_litres} L` : '—'}
          </p>
          <p className="text-xs text-neutral-500">
            {summary?.highest_day ? summary.highest_day.date : 'No records in range'}
          </p>
        </div>

        <div className="glass rounded-3xl p-5 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Lowest Recorded Day</span>
          <p className="text-2xl font-black text-sky-600 dark:text-sky-400">
            {summary?.lowest_day ? `${summary.lowest_day.total_litres} L` : '—'}
          </p>
          <p className="text-xs text-neutral-500">
            {summary?.lowest_day ? summary.lowest_day.date : 'No records in range'}
          </p>
        </div>
      </div>

      {/* Main Bar Chart: Morning vs Evening Stacked per Period Bucket */}
      <div className="glass rounded-3xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
              {period.charAt(0).toUpperCase() + period.slice(1)} Yield Comparison (Morning vs Evening)
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {data?.days_with_records ?? 0} of {data?.total_calendar_days ?? 0} calendar days have recorded production
            </p>
          </div>
          {analyticsQuery.isFetching && (
            <span className="text-xs font-semibold text-emerald-500">Updating...</span>
          )}
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={chart.margin}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
              <XAxis dataKey="label" interval="preserveStartEnd" minTickGap={chart.minTickGap} tickMargin={6} tick={{ fontSize: chart.tickFont, fill: 'var(--chart-axis)' }} />
              <YAxis width={chart.yWidth} tick={{ fontSize: chart.tickFont, fill: 'var(--chart-axis)' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'rgba(20, 20, 20, 0.88)',
                  borderColor: 'rgba(255, 255, 255, 0.15)',
                  borderRadius: '12px',
                  color: '#fff',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="Morning" fill="var(--chart-a)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Evening" fill="var(--chart-b)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top vs Low Performers & Session Pie */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top & Low Performers */}
        <div className="lg:col-span-2 glass rounded-3xl p-5 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                <Award size={15} className="text-amber-500" /> Top Producing Cows
              </h3>
              <span className="text-xs text-neutral-400">Selected Period Total</span>
            </div>
            <div className="space-y-2.5">
              {(data?.top_performers ?? []).map((c, i) => (
                <div
                  key={c.cow_id}
                  className="flex items-center justify-between p-3 rounded-2xl glass border border-white/40 dark:border-white/5"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                        i === 0 ? 'bg-amber-500 text-white' : 'bg-black/10 dark:bg-white/10 text-neutral-700 dark:text-neutral-200'
                      }`}
                    >
                      {c.rank}
                    </span>
                    <div>
                      <h4 className="text-xs font-bold text-neutral-900 dark:text-white">{c.display_name}</h4>
                      <span className="text-[10px] text-neutral-500 font-mono">
                        {c.cow_code} · {c.recorded_sessions} sessions
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <div className="text-right">
                      <span className="text-neutral-400 block text-[10px]">Avg/Session</span>
                      <span className="font-semibold text-neutral-800 dark:text-neutral-200">{c.avg_per_session} L</span>
                    </div>
                    <div className="text-right">
                      <span className="text-neutral-400 block text-[10px]">Total</span>
                      <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">{c.total_litres} L</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-black/5 dark:border-white/10">
            <h3 className="text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Milk size={14} className="text-sky-500" /> Lowest Producing Active Cows
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              {(data?.low_performers ?? []).map(c => (
                <div key={c.cow_id} className="p-3 rounded-2xl bg-black/5 dark:bg-white/5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-neutral-900 dark:text-white">{c.display_name}</span>
                    <span className="font-mono text-[10px] text-neutral-400">{c.cow_code}</span>
                  </div>
                  <p className="text-base font-black text-sky-600 dark:text-sky-400 mt-1">{c.total_litres} L</p>
                  <p className="text-[10px] text-neutral-500">Avg {c.avg_per_session} L/session</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Morning vs Evening Split Pie */}
        <div className="glass rounded-3xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider mb-2">
              Morning vs. Evening Split
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
              Exact period share calculated on server
            </p>

            <div className="h-44 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sessionBreakdown}
                    innerRadius={50}
                    outerRadius={70}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {sessionBreakdown.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2 mt-4 text-xs">
              {sessionBreakdown.map(s => (
                <div key={s.name} className="flex justify-between items-center">
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                    {s.name}
                  </span>
                  <span className="font-bold text-neutral-900 dark:text-white">{s.value.toFixed(2)} L</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AnalyticsPage
