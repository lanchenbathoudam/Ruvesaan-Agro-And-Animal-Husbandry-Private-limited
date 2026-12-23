import React, { useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  Milk,
  TrendingUp,
  Sunrise,
  Sunset,
  IndianRupee,
  Truck,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  Award,
  CloudSun,
} from 'lucide-react'
import { useChartAxis } from '../hooks/useMediaQuery'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { useFarm } from '../context/FarmContext'
import StatCard from '../components/StatCard'
import IntelPanel from '../components/IntelPanel'
import ExpectedIncomeCard from '../components/ExpectedIncomeCard'
import { useAuth } from '../context/AuthContext'
import StickyActionBar from '../components/StickyActionBar'
import { ScrollReveal } from '../landing/components/text'
import { useI18n } from '../context/I18nContext'

export const Dashboard: React.FC = () => {
  const chart = useChartAxis()
  const { tx } = useI18n()
  const actionsRef = useRef<HTMLDivElement>(null)
  const { cows, records, sessionTotals, getSessionLitres, supply, payments, rate } = useFarm()
  const { user } = useAuth()
  const canEditBudget = user?.role === 'ADMIN' || user?.role === 'RECORDER'

  // Calculate dynamic dashboard stats
  const activeCows = cows.filter(c => c.status === 'ACTIVE')
  const dryCows = cows.filter(c => c.status === 'DRY')
  const sickCows = cows.filter(c => c.status === 'SICK')

  // Group latest production records by date
  const allDates = [...new Set([...records.map(r => r.production_date), ...sessionTotals.map(t => t.date)])].sort()
  const latestDate = allDates.length > 0
    ? allDates[allDates.length - 1]
    : new Date().toISOString().split('T')[0]

  const todayRecords = records.filter(r => r.production_date === latestDate)
  const todayMorningLitres = getSessionLitres(latestDate, 'MORNING')
  const todayEveningLitres = getSessionLitres(latestDate, 'EVENING')
  const todayTotalLitres = todayMorningLitres + todayEveningLitres

  // 7-day trend data for chart
  const trendData = useMemo(() => {
    const dates = [...new Set([...records.map(r => r.production_date), ...sessionTotals.map(t => t.date)])].sort().slice(-7)
    return dates.map(d => {
      const m = getSessionLitres(d, 'MORNING')
      const e = getSessionLitres(d, 'EVENING')
      return {
        date: d.slice(5), // MM-DD
        Morning: Number(m.toFixed(1)),
        Evening: Number(e.toFixed(1)),
        Total: Number((m + e).toFixed(1)),
      }
    })
  }, [records, sessionTotals]) // eslint-disable-line react-hooks/exhaustive-deps

  // Financial calculations
  const totalSuppliedLitres = supply.reduce((sum, s) => sum + s.quantity_litres, 0)
  const totalSupplyValue = supply.reduce((sum, s) => sum + s.total_amount, 0)
  const totalPaymentsReceived = payments.reduce((sum, p) => sum + p.amount, 0)
  const outstandingBalance = Math.max(0, totalSupplyValue - totalPaymentsReceived)

  // Top producing cow today
  const cowPerformance = useMemo(() => {
    const map = new Map<number, { cow: typeof cows[0]; total: number }>()
    todayRecords.forEach(r => {
      const cow = cows.find(c => c.id === r.cow_id)
      if (cow) {
        const cur = map.get(cow.id) || { cow, total: 0 }
        cur.total += r.quantity_litres
        map.set(cow.id, cur)
      }
    })
    return Array.from(map.values()).sort((a, b) => b.total - a.total)
  }, [todayRecords, cows])

  const topCow = cowPerformance[0]

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
            {tx('Farm Operations Control')}
          </h2>
        </div>
        <div ref={actionsRef} className="flex items-center gap-2.5">
          <Link
            to="/milk-entry"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-md shadow-emerald-600/30 transition-all hover:-translate-y-0.5 press"
          >
            <Sparkles size={15} />
            <span>{tx('Record Milking Session')}</span>
          </Link>
          <Link
            to="/supply"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl glass text-neutral-700 dark:text-neutral-200 text-xs font-semibold hover:border-emerald-500/40 transition-all press"
          >
            <Truck size={15} />
            <span>{tx('Record Supply')}</span>
          </Link>
        </div>
      </div>

      {/* Primary KPI Grid (6 Glass Stat Cards) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <StatCard
          icon={Milk}
          chip="icon-chip-emerald"
          label={tx("Today's Yield")}
          value={`${todayTotalLitres.toFixed(1)} L`}
          subValue={tx('Total')}
          accent="text-emerald-500"
          seed={0}
        />
        <StatCard
          icon={Sunrise}
          chip="icon-chip-amber"
          label={tx('Morning Session')}
          value={`${todayMorningLitres.toFixed(1)} L`}
          subValue={`${((todayMorningLitres / (todayTotalLitres || 1)) * 100).toFixed(0)}%`}
          accent="text-amber-500"
          seed={1}
        />
        <StatCard
          icon={Sunset}
          chip="icon-chip-sky"
          label={tx('Evening Session')}
          value={`${todayEveningLitres.toFixed(1)} L`}
          subValue={`${((todayEveningLitres / (todayTotalLitres || 1)) * 100).toFixed(0)}%`}
          accent="text-sky-500"
          seed={2}
        />
        <StatCard
          icon={TrendingUp}
          chip="icon-chip-blue"
          label={tx('Active Milking')}
          value={`${activeCows.length} / ${cows.length}`}
          subValue={tx('Cows')}
          accent="text-blue-500"
          seed={3}
        />
        <StatCard
          icon={Truck}
          chip="icon-chip-violet"
          label={tx('Dispatched Supply')}
          value={`${totalSuppliedLitres.toFixed(0)} L`}
          subValue={`₹${rate.rate_per_litre}/L`}
          accent="text-violet-500"
          seed={0}
        />
        <StatCard
          icon={IndianRupee}
          chip="icon-chip-rose"
          label={tx('Balance Due')}
          value={`₹${outstandingBalance.toLocaleString('en-IN')}`}
          subValue={tx('Co-op')}
          accent="text-rose-500"
          seed={1}
        />
      </div>

      {/* Expected income vs. spending (ML forecast) */}
      <ScrollReveal>
        <ExpectedIncomeCard compact canEdit={canEditBudget} />
      </ScrollReveal>

      {/* Main Charts & Telemetry Bento Section */}
      <ScrollReveal>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Production Trends Chart (2 Columns) */}
        <div className="lg:col-span-2 glass lg-track rounded-3xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
                {tx('7-Day Production Curve (Litres)')}
              </h3>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                {tx('Morning')}
              </span>
              <span className="flex items-center gap-1.5 text-sky-600 dark:text-sky-400">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" />
                {tx('Evening')}
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={chart.margin}>
                <defs>
                  <linearGradient id="morningGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-a)" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="var(--chart-a)" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="eveningGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-b)" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="var(--chart-b)" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="date" interval="preserveStartEnd" minTickGap={chart.minTickGap} tickMargin={6} tick={{ fontSize: chart.tickFont, fill: 'var(--chart-axis)' }} />
                <YAxis width={chart.yWidth} tick={{ fontSize: chart.tickFont, fill: 'var(--chart-axis)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(20, 20, 20, 0.85)',
                    borderColor: 'rgba(255, 255, 255, 0.15)',
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="Morning" name={tx('Morning')} stroke="var(--chart-a)" strokeWidth={2.5} fillOpacity={1} fill="url(#morningGrad)" />
                <Area type="monotone" dataKey="Evening" name={tx('Evening')} stroke="var(--chart-b)" strokeWidth={2.5} fillOpacity={1} fill="url(#eveningGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-black/5 dark:border-white/10 text-xs text-neutral-500 dark:text-neutral-400">
            <span>{tx('Average Daily Yield: ~{litres} L', { litres: (todayTotalLitres || 150).toFixed(1) })}</span>
            <Link to="/analytics" className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline inline-flex items-center gap-1">
              Deep-Dive Analytics <ArrowRight size={12} />
            </Link>
          </div>
        </div>

        {/* Right Side Stack: Top Cow & Weather Sky Card */}
        <div className="space-y-6">
          {/* Top Producing Cow Card */}
          <div className="glass lg-track rounded-3xl p-5 relative overflow-hidden">
            <div className="flex items-center justify-between mb-3">
              <span className="text-mini font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                {tx('Top Performer Today')}
              </span>
              <Award className="text-amber-500" size={18} />
            </div>

            {topCow ? (
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl icon-chip icon-chip-amber text-lg font-black shrink-0">
                  {topCow.cow.cow_code.replace('COW-', '')}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-base font-bold text-neutral-900 dark:text-white truncate">
                    {topCow.cow.display_name}
                  </h4>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                    {topCow.cow.breed} · {topCow.cow.cow_code}
                  </p>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                      {topCow.total.toFixed(1)} L
                    </span>
                    <span className="text-mini text-neutral-400">{tx('combined day yield')}</span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-neutral-400">{tx('No session logged yet today.')}</p>
            )}
          </div>

          {/* Pasture & Weather Micro-Animated Panel */}
          <IntelPanel
            icon={CloudSun}
            chip="icon-chip-sky"
            title={tx('Farm Environment & Pasture')}
            badge={tx('Ideal Conditions')}
            badgeTone="bg-sky-500/10 text-sky-600 dark:text-sky-300 border-sky-500/20"
            isWeather={true}
          >
            <div className="text-xs text-neutral-700 dark:text-neutral-300 space-y-1.5">
              <div className="flex justify-between">
                <span>{tx('Temperature:')}</span>
                <span className="font-semibold text-neutral-900 dark:text-white">{tx('24°C · Light Breeze')}</span>
              </div>
              <div className="flex justify-between">
                <span>{tx('Grazing Pasture:')}</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">{tx('Green Clover / Sudan Grass')}</span>
              </div>
              <div className="flex justify-between">
                <span>{tx('Clean Water Troughs:')}</span>
                <span className="font-semibold text-neutral-900 dark:text-white">{tx('Verified 06:00 AM')}</span>
              </div>
            </div>
          </IntelPanel>
        </div>
      </div>

      </ScrollReveal>

      {/* Herd Status Alert & Recent Milking Table */}
      <ScrollReveal>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Herd Status Summary (1 Col) */}
        <div className="glass lg-track rounded-3xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider mb-2">
              {tx('Herd Status Distribution')}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-4">
              {tx('Current operational status across all {count} registered cows', { count: cows.length })}
            </p>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-black/5 dark:bg-white/5">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck size={16} />
                  <span>{tx('Active Milking')}</span>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  {tx('{count} Cows', { count: activeCows.length })}
                </span>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-black/5 dark:bg-white/5">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  <AlertTriangle size={16} />
                  <span>{tx('Dry Period (Pre-calving)')}</span>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  {tx('{count} Cow', { count: dryCows.length })}
                </span>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-black/5 dark:bg-white/5">
                <div className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  <AlertTriangle size={16} />
                  <span>{tx('Sick / Vet Quarantine')}</span>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300">
                  {tx('{count} Cow', { count: sickCows.length })}
                </span>
              </div>
            </div>
          </div>

          <Link
            to="/cows"
            className="mt-4 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center justify-center gap-1.5 py-2 rounded-xl glass"
          >
            Manage Herd Registry <ArrowRight size={13} />
          </Link>
        </div>

        {/* Today's Individual Cow Milking Summary Table (2 Cols) */}
        <div className="lg:col-span-2 glass lg-track rounded-3xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
                {tx('Latest Milking Session Records')}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {tx('Individual yield breakdown for {date}', { date: latestDate })}
              </p>
            </div>
            <Link to="/records" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline">
              {tx('View All Records →')}
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="stack-table w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/5 dark:border-white/10 text-neutral-400 font-medium pb-2">
                  <th className="pb-2">{tx('Cow Code')}</th>
                  <th className="pb-2">{tx('Name')}</th>
                  <th className="pb-2 col-lowpri">{tx('Breed')}</th>
                  <th className="pb-2 text-right">{tx('Morning Yield')}</th>
                  <th className="pb-2 text-right">{tx('Evening Yield')}</th>
                  <th className="pb-2 text-right">{tx('Total')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/5">
                {cows.slice(0, 7).map(cow => {
                  const m = todayRecords.find(r => r.cow_id === cow.id && r.session === 'MORNING')?.quantity_litres || 0
                  const e = todayRecords.find(r => r.cow_id === cow.id && r.session === 'EVENING')?.quantity_litres || 0
                  const t = m + e
                  return (
                    <tr key={cow.id} className="hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                      <td data-label={tx('Cow Code')} className="py-2.5 font-mono font-bold text-neutral-900 dark:text-white">
                        {cow.cow_code}
                      </td>
                      <td data-label={tx('Name')} className="py-2.5 font-semibold text-neutral-800 dark:text-neutral-200">
                        {cow.display_name}
                      </td>
                      <td data-label={tx('Breed')} className="col-lowpri py-2.5 text-neutral-500 dark:text-neutral-400">
                        {cow.breed}
                      </td>
                      <td data-label={tx('Morning Yield')} className="py-2.5 text-right font-semibold text-amber-600 dark:text-amber-400">
                        {m > 0 ? `${m.toFixed(1)} L` : '—'}
                      </td>
                      <td data-label={tx('Evening Yield')} className="py-2.5 text-right font-semibold text-sky-600 dark:text-sky-400">
                        {e > 0 ? `${e.toFixed(1)} L` : '—'}
                      </td>
                      <td data-label={tx('Total')} className="py-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        {t > 0 ? `${t.toFixed(1)} L` : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      </ScrollReveal>

      <StickyActionBar watchRef={actionsRef}>
        <Link
          to="/milk-entry"
          className="press inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-emerald-600/30"
        >
          <Sparkles size={15} />
          <span>{tx('Record Milking')}</span>
        </Link>
        <Link
          to="/supply"
          className="press inline-flex flex-1 items-center justify-center gap-2 rounded-xl glass px-4 py-2.5 text-xs font-semibold text-neutral-700 dark:text-neutral-200"
        >
          <Truck size={15} />
          <span>{tx('Record Supply')}</span>
        </Link>
      </StickyActionBar>
    </div>
  )
}

export default Dashboard
