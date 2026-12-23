import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowUpRight, BrainCircuit, Minus, Pencil, Target, TrendingDown, TrendingUp } from 'lucide-react'
import Modal from './Modal'
import Skeleton from './Skeleton'
import { useChartAxis } from '../hooks/useMediaQuery'
import { extractApiError } from '../services/api'
import { expectedIncomeApi, expenseApi } from '../services/businessApi'
import { inr, todayISO } from '../utils/format'
import type { BudgetStatus, SpendDirection } from '../types/farmBusiness'
import { useI18n } from '../context/I18nContext'

const tooltipStyle = {
  backgroundColor: 'rgba(20, 20, 20, 0.88)',
  borderColor: 'rgba(255, 255, 255, 0.15)',
  borderRadius: '12px',
  color: '#fff',
  fontSize: '12px',
}

const inputCls = 'w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none'
const labelCls = 'block text-neutral-600 dark:text-neutral-300 font-semibold mb-1'

const STATUS_STYLE: Record<BudgetStatus, { bar: string; text: string; label: string }> = {
  ok: { bar: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400', label: 'Within expected income' },
  warning: { bar: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400', label: 'Nearing expected income' },
  over: { bar: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400', label: 'Spending is above expected income' },
  no_income: { bar: 'bg-neutral-400', text: 'text-neutral-500', label: 'Expected income not set' },
}

const DIRECTION: Record<SpendDirection, { icon: React.ElementType; cls: string; text: string }> = {
  increasing: { icon: TrendingUp, cls: 'text-rose-600 dark:text-rose-400', text: 'Spending is increasing' },
  decreasing: { icon: TrendingDown, cls: 'text-emerald-600 dark:text-emerald-400', text: 'Spending is decreasing' },
  stable: { icon: Minus, cls: 'text-sky-600 dark:text-sky-400', text: 'Spending is stable' },
  unknown: { icon: Minus, cls: 'text-neutral-500', text: 'Trend not available yet' },
}

const num = (v: string | null | undefined): number | null => (v === null || v === undefined ? null : Number(v))

interface Props {
  /** Smaller version for the Dashboard: no model details, link through to Expenses. */
  compact?: boolean
  canEdit?: boolean
}

export const ExpectedIncomeCard: React.FC<Props> = ({ compact = false, canEdit = false }) => {
  const chart = useChartAxis()
  const { tx } = useI18n()
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['expense-budget', 12],
    queryFn: () => expenseApi.budgetOverview(12),
    retry: false,
  })

  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ month: todayISO().slice(0, 7), amount: '', note: '' })
  const [error, setError] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: () => expectedIncomeApi.save({ month: `${form.month}-01`, amount: form.amount, note: form.note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expense-budget'] })
      setOpen(false)
    },
    onError: err => setError(extractApiError(err, tx('Could not save the expected income.'))),
  })

  const data = query.data
  const chartData = useMemo(() => {
    if (!data) return []
    const lastActualIdx = data.series.reduce((acc, p, i) => (p.kind === 'actual' ? i : acc), -1)
    return data.series.map((p, i) => {
      const isFuture = p.kind !== 'actual'
      const fitted = num(p.fitted)
      return {
        label: p.label.split(' ')[0],
        fullLabel: p.label,
        kind: p.kind,
        Spent: num(p.spent),
        'Model fit': p.kind === 'actual' ? fitted : null,
        // The dashed forecast line starts at the last fitted month so the two lines join up.
        Forecast: isFuture ? num(p.predicted) : i === lastActualIdx ? fitted : null,
        band: isFuture && p.lower !== null && p.upper !== null ? [Number(p.lower), Number(p.upper)] : null,
        'Expected income': num(p.expected_income),
      }
    })
  }, [data])

  if (query.isLoading) return <Skeleton className="glass rounded-3xl h-64" />
  if (query.isError || !data) {
    if (compact) return null // e.g. accounts that cannot see expenses simply do not get the card
    return (
      <div className="glass rounded-3xl p-5 text-sm text-rose-700 dark:text-rose-300">
        {extractApiError(query.error, tx('Could not load expected income and the spending forecast.'))}
      </div>
    )
  }

  const m = data.month
  const style = STATUS_STYLE[m.status]
  const dir = DIRECTION[data.model.direction] ?? DIRECTION.unknown
  const DirIcon = dir.icon
  const income = num(m.expected_income)
  const spent = Number(m.spent)
  const remaining = num(m.remaining)
  const barPct = Math.min(100, m.pct_used ?? 0)
  const projectedPct = m.projected_pct
  const hasForecast = data.series.some(p => p.kind === 'forecast')
  const chartHeight = compact ? 220 : 300

  const openEditor = () => {
    setError(null)
    setForm({ month: todayISO().slice(0, 7), amount: income !== null && !m.expected_inherited ? String(income) : '', note: '' })
    setOpen(true)
  }

  return (
    <div className="glass lg-track rounded-3xl p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Target size={16} className="text-emerald-500" /> {tx('Expected income vs. spending')}
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            {tx('{month} · day {day} of {total}', { month: m.label, day: m.days_elapsed, total: m.days_in_month })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:border-emerald-500/40 transition-all press"
            >
              <Pencil size={13} /> {income === null ? tx('Set expected income') : tx('Edit expected income')}
            </button>
          )}
          {compact && (
            <Link to="/expenses" className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline">
              {tx('Expenses')} <ArrowUpRight size={13} />
            </Link>
          )}
        </div>
      </div>

      {/* This month: spent against expected income */}
      {income === null ? (
        <div className="rounded-2xl border border-dashed border-neutral-400/50 p-4 text-sm text-neutral-600 dark:text-neutral-300">
          Set how much income you expect this month to see how much of it your expenses have used.
          {!canEdit && <span className="block text-xs text-neutral-500 mt-1">{tx('Ask an admin or recorder to set it.')}</span>}
          <p className="text-xs text-neutral-500 mt-2">{tx('Spent so far this month:')} <b>{inr(spent, 2)}</b></p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <span className="text-mini font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">{tx('Expected income')}</span>
              <p className="text-2xl font-black text-neutral-900 dark:text-white">{inr(income)}</p>
              {m.expected_inherited && <p className="text-xs text-neutral-500">{tx('Carried over from an earlier month')}</p>}
            </div>
            <div>
              <span className="text-mini font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">{tx('Spent so far')}</span>
              <p className="text-2xl font-black text-neutral-900 dark:text-white">{inr(spent)}</p>
              <p className="text-xs text-neutral-500">{tx('{pct}% of expected income', { pct: m.pct_used?.toFixed(0) ?? '' })}</p>
            </div>
            <div>
              <span className={`text-mini font-bold uppercase tracking-wider ${style.text}`}>
                {remaining !== null && remaining < 0 ? tx('Over by') : tx('Left to spend')}
              </span>
              <p className="text-2xl font-black text-neutral-900 dark:text-white">{inr(Math.abs(remaining ?? 0))}</p>
              {m.daily_allowance_left && <p className="text-xs text-neutral-500">{tx('about {amount} a day for the rest of the month', { amount: inr(m.daily_allowance_left) })}</p>}
            </div>
          </div>

          <div>
            <div
              role="progressbar"
              aria-label={tx('Share of expected income spent')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(m.pct_used ?? 0)}
              className="h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden"
            >
              <div className={`h-full rounded-full ${style.bar} transition-all`} style={{ width: `${barPct}%` }} />
            </div>
            <div className="flex flex-wrap justify-between gap-x-4 text-xs mt-1.5">
              <span className={`font-semibold ${style.text}`}>{tx(style.label)}</span>
              {m.projected_month_end && (
                <span className="text-neutral-500">
                  {tx('Projected month-end:')} <b className="text-neutral-800 dark:text-neutral-200">{inr(m.projected_month_end)}</b>
                  {projectedPct !== null && ` ${tx('({pct}% of expected income)', { pct: projectedPct.toFixed(0) })}`}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ML trend + forecast */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className={`inline-flex items-center gap-1.5 text-sm font-bold ${dir.cls}`}>
            <DirIcon size={16} /> {tx(dir.text)}
          </span>
          <span className="inline-flex items-center gap-1.5 text-mini text-neutral-500">
            <BrainCircuit size={13} /> {data.model.trained ? `${tx('ML forecast')} · ${data.model.label}` : tx('ML forecast')}
          </span>
        </div>

        {!data.model.trained ? (
          <p className="text-xs text-neutral-500 rounded-2xl bg-black/5 dark:bg-white/5 p-3">{data.model.note}</p>
        ) : (
          <div role="img" aria-label={tx('Monthly spending, expected income and machine-learning forecast')} style={{ height: chartHeight }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={chart.margin}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid, rgba(128,128,128,0.2))" vertical={false} />
                <XAxis dataKey="label" interval="preserveStartEnd" minTickGap={chart.minTickGap} tickMargin={6} tick={{ fontSize: chart.tickFont, fill: 'var(--chart-axis)' }} />
                <YAxis width={chart.yWidth} tick={{ fontSize: chart.tickFont, fill: 'var(--chart-axis)' }} tickFormatter={v => (v >= 1000 ? `${v / 1000}k` : String(v))} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelFormatter={(_l, items) => items?.[0]?.payload?.fullLabel ?? ''}
                  formatter={(value, name) => {
                    if (Array.isArray(value)) return [`${inr(value[0])} – ${inr(value[1])}`, '80% range']
                    return [inr(value as number), name as string]
                  }}
                />
                <Legend wrapperStyle={{ fontSize: chart.narrow ? 11 : 12, paddingTop: 4 }} />
                <Area dataKey="band" name={tx('Forecast range')} stroke="none" fill="var(--chart-b)" fillOpacity={0.18} connectNulls={false} isAnimationActive={false} legendType="none" />
                <Bar dataKey="Spent" name={tx('Spent')} radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {chartData.map(d => (
                    <Cell key={d.fullLabel} fill="var(--chart-a)" fillOpacity={d.kind === 'current' ? 0.45 : 0.85} />
                  ))}
                </Bar>
                <Line dataKey="Model fit" name={tx('Model fit')} stroke="var(--chart-b)" strokeWidth={2} dot={false} connectNulls />
                {hasForecast && (
                  <Line dataKey="Forecast" name={tx('Forecast')} stroke="var(--chart-b)" strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 3 }} connectNulls />
                )}
                <Line dataKey="Expected income" name={tx('Expected income')} type="stepAfter" stroke="#10b981" strokeWidth={2} dot={false} connectNulls />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}

        {!compact && data.model.trained && (
          <p className="text-xs text-neutral-500 mt-2 leading-relaxed">
            Trained on {data.model.n_months} completed months with {data.model.library}. Candidate models (average, linear, robust and
            curved trends) are compared on how well each predicts the next unseen month; the best one is shown
            {data.model.cv_relative_error_pct !== undefined && <> (typical error ≈ {data.model.cv_relative_error_pct}% of monthly spend)</>}.
            Confidence: <b>{data.model.confidence}</b>. The shaded band is an 80% range, and the current month's bar is spending so far.
          </p>
        )}
      </div>

      {/* Edit expected income */}
      <Modal isOpen={open} onClose={() => setOpen(false)} title={tx('Expected income')}>
        <form
          className="space-y-4 text-sm"
          onSubmit={e => {
            e.preventDefault()
            setError(null)
            save.mutate()
          }}
        >
          <div>
            <label htmlFor="ei-month" className={labelCls}>{tx('Month')}</label>
            <input id="ei-month" type="month" required value={form.month} onChange={e => setForm(f => ({ ...f, month: e.target.value }))} className={inputCls} />
          </div>
          <div>
            <label htmlFor="ei-amount" className={labelCls}>{tx('Expected income (₹)')}</label>
            <input id="ei-amount" type="number" inputMode="decimal" min="0.01" step="0.01" required value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className={inputCls} placeholder="e.g. 85000" />
            <p className="text-xs text-neutral-500 mt-1">{tx('Applies to this month and every later month until you change it.')}</p>
          </div>
          <div>
            <label htmlFor="ei-note" className={labelCls}>{tx('Note (optional)')}</label>
            <input id="ei-note" maxLength={255} value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} className={inputCls} />
          </div>
          {error && <p role="alert" className="text-rose-600 dark:text-rose-400 text-xs">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl glass font-semibold text-neutral-700 dark:text-neutral-200 press">{tx('Cancel')}</button>
            <button type="submit" disabled={save.isPending} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold press">
              {save.isPending ? tx('Saving…') : tx('Save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

export default ExpectedIncomeCard
