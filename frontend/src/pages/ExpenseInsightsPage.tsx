import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AlertTriangle, BrainCircuit, CheckCircle2, Info, TrendingDown, TrendingUp, Minus, Copy, ArrowUpRight } from 'lucide-react'
import { expenseApi } from '../services/businessApi'
import { extractApiError } from '../services/api'
import PillTabs from '../components/PillTabs'
import Skeleton from '../components/Skeleton'
import { useChartAxis } from '../hooks/useMediaQuery'
import { inr } from '../utils/format'
import type { InsightTip } from '../types/farmBusiness'

const tooltipStyle = {
  backgroundColor: 'rgba(20, 20, 20, 0.88)',
  borderColor: 'rgba(255, 255, 255, 0.15)',
  borderRadius: '12px',
  color: '#fff',
  fontSize: '12px',
}

const tipStyle: Record<InsightTip['severity'], { icon: React.ReactNode; cls: string }> = {
  warning: { icon: <AlertTriangle size={16} className="text-amber-500 shrink-0 mt-0.5" />, cls: 'border-amber-500/40 bg-amber-500/10' },
  info: { icon: <Info size={16} className="text-sky-500 shrink-0 mt-0.5" />, cls: 'border-sky-500/30 bg-sky-500/10' },
  good: { icon: <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />, cls: 'border-emerald-500/30 bg-emerald-500/10' },
}

export const ExpenseInsightsPage: React.FC = () => {
  const chart = useChartAxis()
  const [months, setMonths] = useState('6')
  const query = useQuery({
    queryKey: ['expense-insights', months],
    queryFn: () => expenseApi.aiInsights(Number(months)),
  })
  const data = query.data

  if (query.isLoading) return <Skeleton className="glass rounded-3xl h-48" />
  if (query.isError || !data) {
    return (
      <div className="glass rounded-3xl p-6 text-sm text-rose-700 dark:text-rose-300">
        {extractApiError(query.error, 'Could not load the expense insights.')}
      </div>
    )
  }

  const s = data.summary
  const current = data.monthly[data.monthly.length - 1]
  const lastWithCpl = [...data.monthly].reverse().find(m => m.cost_per_litre)
  const rate = s.average_selling_rate_per_litre ? Number(s.average_selling_rate_per_litre) : null
  const cpl = lastWithCpl ? Number(lastWithCpl.cost_per_litre) : null
  const net = Number(current.net_profit)
  const TrendIcon = s.forecast_trend === 'rising' ? TrendingUp : s.forecast_trend === 'falling' ? TrendingDown : Minus

  const chartData = data.monthly.map(m => ({
    label: m.label.split(' ')[0],
    Expenses: Number(m.total_expense),
    Income: Number(m.total_revenue),
    'Cost per litre': m.cost_per_litre ? Number(m.cost_per_litre) : null,
  }))
  const hasCpl = chartData.some(c => c['Cost per litre'] !== null)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white flex items-center gap-2">
            <BrainCircuit className="text-emerald-500" /> AI Expense Insights
          </h2>
          <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5">
            What your expenses mean for profit, what next month may cost, and what looks unusual
          </p>
        </div>
        <PillTabs
          size="sm"
          tabs={[{ key: '3', label: '3 months' }, { key: '6', label: '6 months' }, { key: '12', label: '12 months' }]}
          active={months}
          onChange={setMonths}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass rounded-3xl p-5 space-y-1">
          <span className="text-micro font-bold uppercase tracking-wider text-neutral-400">Spent in {s.current_month}</span>
          <p className="text-2xl font-black text-neutral-900 dark:text-white">{inr(s.month_to_date)}</p>
          <p className="text-xs text-neutral-500">
            {s.projected_month_end ? `At this pace about ${inr(s.projected_month_end)} by month end (a big one-off purchase can skew this)` : 'Too early in the month to project'}
          </p>
        </div>

        <div className="glass rounded-3xl p-5 space-y-1">
          <span className="text-micro font-bold uppercase tracking-wider text-neutral-400">Forecast: next month</span>
          <p className="text-2xl font-black text-sky-600 dark:text-sky-400">
            {s.next_month_forecast ? inr(s.next_month_forecast) : '—'}
          </p>
          <p className="text-xs text-neutral-500 inline-flex items-center gap-1">
            {s.next_month_forecast ? (
              <>
                <TrendIcon size={13} /> {s.forecast_trend} · {s.forecast_confidence} confidence
              </>
            ) : (
              'Needs at least one full month of expenses'
            )}
          </p>
        </div>

        <div className="glass rounded-3xl p-5 space-y-1">
          <span className="text-micro font-bold uppercase tracking-wider text-neutral-400">
            Cost per litre{lastWithCpl ? ` (${lastWithCpl.label})` : ''}
          </span>
          <p className={`text-2xl font-black ${cpl !== null && rate !== null && cpl >= rate ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {cpl !== null ? inr(cpl, 2) : '—'}
          </p>
          <p className="text-xs text-neutral-500">
            {rate !== null ? `Milk sells for about ${inr(rate, 2)}/L` : 'No milk sales to compare with yet'}
          </p>
        </div>

        <div className="glass rounded-3xl p-5 space-y-1">
          <span className="text-micro font-bold uppercase tracking-wider text-neutral-400">Profit so far in {s.current_month}</span>
          <p className={`text-2xl font-black ${net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
            {net < 0 ? '−' : ''}{inr(Math.abs(net))}
          </p>
          <p className="text-xs text-neutral-500">
            Income {inr(current.total_revenue)} (milk + store) − expenses {inr(current.total_expense)}
          </p>
        </div>
      </div>

      <div className="glass rounded-3xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">What the assistant noticed</h3>
        {data.tips.length === 0 ? (
          <p className="text-xs text-neutral-500">Nothing stands out right now.</p>
        ) : (
          <ul className="space-y-2">
            {data.tips.map(t => (
              <li key={t.title} className={`flex gap-3 p-3 rounded-2xl border text-xs ${tipStyle[t.severity].cls}`}>
                {tipStyle[t.severity].icon}
                <div>
                  <p className="font-bold text-neutral-900 dark:text-white">{t.title}</p>
                  <p className="text-neutral-700 dark:text-neutral-300 mt-0.5">{t.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass rounded-3xl p-5">
          <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider mb-1">Income vs expenses</h3>
          <p className="text-xs text-neutral-500 mb-4">Income = milk supplied to buyers + store sales</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={chart.margin}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="label" interval="preserveStartEnd" minTickGap={chart.minTickGap} tickMargin={6} tick={{ fontSize: chart.tickFont, fill: 'var(--chart-axis)' }} />
                <YAxis width={chart.yWidth} tick={{ fontSize: chart.tickFont, fill: 'var(--chart-axis)' }} tickFormatter={v => (v >= 1000 ? `${v / 1000}k` : String(v))} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => inr(v)} />
                <Legend wrapperStyle={{ fontSize: chart.narrow ? 11 : 12, paddingTop: 4 }} />
                <Bar dataKey="Income" fill="var(--chart-b)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Expenses" fill="var(--chart-a)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass rounded-3xl p-5">
          <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider mb-1">Cost to produce a litre</h3>
          <p className="text-xs text-neutral-500 mb-4">All logged expenses ÷ litres milked, per month</p>
          {hasCpl ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={chart.margin}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis dataKey="label" interval="preserveStartEnd" minTickGap={chart.minTickGap} tickMargin={6} tick={{ fontSize: chart.tickFont, fill: 'var(--chart-axis)' }} />
                  <YAxis width={chart.yWidth} tick={{ fontSize: chart.tickFont, fill: 'var(--chart-axis)' }} tickFormatter={v => `₹${v}`} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => inr(v, 2)} />
                  <Line type="monotone" dataKey="Cost per litre" stroke="var(--chart-b)" strokeWidth={3} dot={{ r: 3 }} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-neutral-500 py-12 text-center">Needs milk records and expenses in the same month.</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass rounded-3xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
            Spending by category ({data.window_months} months)
          </h3>
          {data.category_breakdown.length === 0 ? (
            <p className="text-xs text-neutral-500">No expenses in this period.</p>
          ) : (
            data.category_breakdown.map(c => (
              <div key={c.category} className="text-xs">
                <div className="flex justify-between mb-0.5">
                  <span className="text-neutral-700 dark:text-neutral-300">{c.label}</span>
                  <span className="font-bold text-neutral-900 dark:text-white">
                    {inr(c.total)} <span className="text-neutral-400 font-medium">· {c.share_pct}%</span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${c.share_pct}%` }} />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="glass rounded-3xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">Expected next month</h3>
          {s.forecast_by_category.length === 0 ? (
            <p className="text-xs text-neutral-500">Not enough history to forecast yet.</p>
          ) : (
            <>
              <ul className="space-y-1.5 text-xs">
                {s.forecast_by_category.map(c => (
                  <li key={c.category} className="flex justify-between">
                    <span className="text-neutral-700 dark:text-neutral-300">{c.label}</span>
                    <span className="font-bold text-neutral-900 dark:text-white">{inr(c.amount)}</span>
                  </li>
                ))}
              </ul>
              <p className="text-mini text-neutral-500">
                Based on a weighted average of recent full months (newest counts most). It is an estimate, not a promise: one-off purchases will change it.
              </p>
            </>
          )}
        </div>
      </div>

      <div className="glass rounded-3xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">Unusual entries to double-check</h3>
        {data.anomalies.length === 0 ? (
          <p className="text-xs text-neutral-500">No unusually high or duplicate expenses found.</p>
        ) : (
          <ul className="space-y-2">
            {data.anomalies.map(a => (
              <li key={`${a.type}-${a.id}`} className="flex gap-3 p-3 rounded-2xl glass text-xs">
                {a.type === 'possible_duplicate' ? (
                  <Copy size={16} className="text-amber-500 shrink-0 mt-0.5" />
                ) : (
                  <ArrowUpRight size={16} className="text-rose-500 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="font-bold text-neutral-900 dark:text-white">
                    {inr(a.amount, 2)} · {a.description} <span className="text-neutral-400 font-medium">({a.date})</span>
                  </p>
                  <p className="text-neutral-600 dark:text-neutral-300 mt-0.5">{a.message}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Link to="/expenses" className="inline-block text-xs font-semibold text-emerald-600 dark:text-emerald-400 underline">
          Go to Expenses to fix or delete an entry
        </Link>
      </div>

      <p className="text-mini text-neutral-500 text-center">{data.engine}. Suggestions are guidance for you to check, not financial advice.</p>
    </div>
  )
}

export default ExpenseInsightsPage
