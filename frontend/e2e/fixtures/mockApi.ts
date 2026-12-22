// Realistic fake backend for the responsive suite. It deliberately includes
// long names, long notes, many rows and large amounts so layouts are stressed
// the way real farm data will stress them.
import type { Page } from '@playwright/test'

export const USER = { id: 1, username: 'admin', first_name: 'Farm', last_name: 'Admin', role: 'ADMIN' }

const today = new Date()
const iso = (offset: number) => {
  const d = new Date(today)
  d.setDate(d.getDate() + offset)
  return d.toISOString().split('T')[0]
}

const LONG_NOTE =
  'Vet advised reduced concentrate for two weeks, monitor udder swelling after the evening session and report to the farm manager.'

const cows = Array.from({ length: 24 }, (_, i) => ({
  id: i + 1,
  cow_code: `COW-${String(i + 1).padStart(3, '0')}`,
  display_name: i % 5 === 0 ? 'Lakshmi Narayani Venkatasubramanian' : ['Gauri', 'Kamadhenu', 'Nandini', 'Radha', 'Kaveri'][i % 5],
  breed: i % 3 === 0 ? 'Holstein Friesian Cross (HF x Sahiwal)' : 'Jersey Cross',
  status: i % 9 === 0 ? 'SICK' : i % 7 === 0 ? 'DRY' : 'ACTIVE',
  joined_on: iso(-400 - i * 7),
  notes: i % 2 === 0 ? LONG_NOTE : '',
  days_in_herd: 120 + i * 9,
  last_production_litres: (8 + (i % 8)).toFixed(2),
  weekly_avg_litres: (9 + (i % 6)).toFixed(2),
}))

const records = Array.from({ length: 40 }, (_, i) => ({
  id: i + 1,
  cow: (i % 24) + 1,
  cow_code: `COW-${String((i % 24) + 1).padStart(3, '0')}`,
  cow_name: cows[i % 24].display_name,
  production_date: iso(-Math.floor(i / 4)),
  session: i % 2 === 0 ? 'MORNING' : 'EVENING',
  quantity_litres: (5 + (i % 9) * 0.75).toFixed(2),
  notes: i % 3 === 0 ? LONG_NOTE : '',
  entered_by_name: 'Farm Admin',
  created_at: new Date().toISOString(),
}))

const buyers = [
  {
    id: 1,
    name: 'Apex Dairy Farmers Cooperative Union Limited',
    contact_person: 'Ramesh Patel (Procurement Officer)',
    phone: '+91 98765 43210',
    email: 'procurement@apexdairycooperative.example.org',
    address: 'Regional Milk Chilling Centre, Sector 4, Anand Taluka, Gujarat',
    is_active: true,
    total_supplied_litres: '184520.50',
    total_billed_amount: '7842621.25',
  },
]

const supply = Array.from({ length: 25 }, (_, i) => ({
  id: i + 1,
  buyer: 1,
  buyer_name: buyers[0].name,
  supply_date: iso(-i),
  session: ['MORNING', 'EVENING', 'FULL_DAY'][i % 3],
  quantity_litres: (120 + i * 3.5).toFixed(2),
  rate_per_litre_applied: '42.50',
  total_amount: ((120 + i * 3.5) * 42.5).toFixed(2),
  notes: i % 4 === 0 ? LONG_NOTE : '',
}))

const payments = Array.from({ length: 20 }, (_, i) => ({
  id: i + 1,
  buyer: 1,
  buyer_name: buyers[0].name,
  payment_date: iso(-i * 2),
  amount: (150000 + i * 12345.67).toFixed(2),
  method: ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE'][i % 4],
  reference_no: `REF-2026-${String(100000 + i)}-HDFC`,
  notes: i % 3 === 0 ? LONG_NOTE : '',
}))

const products = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  name: i % 2 ? 'Organic Vermicompost (50 kg bag, farm-certified)' : 'A2 Desi Cow Ghee, hand-churned',
  category: ['COW', 'MILK', 'DAIRY', 'DUNG', 'COMPOST', 'OTHER'][i % 6],
  category_label: ['Cows', 'Milk', 'Ghee, curd & paneer', 'Cow dung', 'Compost', 'Other'][i % 6],
  unit: ['HEAD', 'LITRE', 'KG', 'TRACTOR_LOAD', 'BAG', 'PIECE'][i % 6],
  unit_label: ['per animal', 'per litre', 'per kg', 'per tractor trolley', 'per bag', 'per piece'][i % 6],
  unit_price: (250 + i * 1375.5).toFixed(2),
  track_stock: i % 2 === 0,
  stock_quantity: (10 + i).toFixed(2),
  cow: null,
  cow_code: null,
  cow_name: null,
  description: i % 3 === 0 ? LONG_NOTE : '',
  is_active: true,
}))

const sales = Array.from({ length: 25 }, (_, i) => ({
  id: i + 1,
  product: (i % 12) + 1,
  product_name: products[i % 12].name,
  product_category: products[i % 12].category,
  product_unit: products[i % 12].unit,
  sale_date: iso(-i),
  customer_name: i % 2 ? 'Shri Venkatesh Agro Traders and Suppliers' : 'Local customer',
  customer_phone: '+91 91234 56789',
  quantity: (1 + (i % 5)).toFixed(2),
  unit_price: products[i % 12].unit_price,
  total_amount: ((1 + (i % 5)) * Number(products[i % 12].unit_price)).toFixed(2),
  payment_method: ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE'][i % 4],
  payment_status: i % 3 === 0 ? 'PENDING' : 'PAID',
  notes: i % 4 === 0 ? LONG_NOTE : '',
  sold_by_name: 'Farm Admin',
}))

const CATS = ['FEED', 'VETERINARY', 'MEDICINE', 'EQUIPMENT', 'LABOR', 'UTILITIES', 'TRANSPORT', 'OTHER']
const CAT_LABELS = ['Feed & Fodder', 'Veterinary / Medical', 'Medicine & Supplements', 'Equipment & Maintenance', 'Labour / Wages', 'Electricity, Water & Utilities', 'Transport & Fuel', 'Other']
const expenses = Array.from({ length: 30 }, (_, i) => ({
  id: i + 1,
  expense_date: iso(-i),
  category: CATS[i % 8],
  category_label: CAT_LABELS[i % 8],
  amount: (800 + i * 437.25).toFixed(2),
  description: i % 3 === 0 ? 'Cotton seed cake and mineral mixture for the lactating herd, two month stock' : 'Diesel for fodder chopper',
  vendor: i % 2 ? 'Shree Ganesh Agro Feeds and Veterinary Supplies' : 'Local vendor',
  ai_categorized: i % 4 === 0,
  entered_by_name: 'Farm Admin',
}))

const months = Array.from({ length: 6 }, (_, i) => ({
  month: iso(-30 * (5 - i)).slice(0, 7),
  label: ['Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026', 'Nov 2026', 'Dec 2026'][i],
  is_current: i === 5,
  days_elapsed: 18,
  days_in_month: 31,
  total_expense: String(120000 + i * 8000),
  by_category: { FEED: '60000', VETERINARY: '15000' },
  litres_produced: String(5200 + i * 150),
  cost_per_litre: '23.10',
  cost_per_cow: '5200.00',
  milk_revenue: String(220000 + i * 5000),
  store_revenue: String(30000 + i * 2000),
  total_revenue: String(250000 + i * 7000),
  net_profit: String(130000 - i * 1000),
}))

const insights = {
  generated_for: iso(0),
  window_months: 6,
  engine: 'offline',
  summary: {
    current_month: 'Dec 2026',
    month_to_date: '98000.00',
    previous_month_total: '152000.00',
    projected_month_end: '168000.00',
    next_month_forecast: '161000.00',
    forecast_trend: 'rising',
    forecast_confidence: 'medium',
    forecast_by_category: [{ category: 'FEED', label: 'Feed & Fodder', amount: '90000.00' }],
    window_total: '800000.00',
    average_monthly: '133000.00',
    average_selling_rate_per_litre: '42.50',
    active_herd_size: 20,
  },
  monthly: months,
  category_breakdown: CATS.map((c, i) => ({ category: c, label: CAT_LABELS[i], total: String(90000 - i * 9000), share_pct: 20 - i })),
  anomalies: [
    { id: 1, type: 'unusually_high', date: iso(-3), category: 'FEED', category_label: 'Feed & Fodder', amount: '48000.00', description: 'Cotton seed cake bulk purchase', message: 'This is much higher than your usual feed purchase.' },
  ],
  tips: [
    { severity: 'warning', title: 'Feed cost per litre is rising', detail: 'Feed spending grew faster than milk production over the last three months.' },
    { severity: 'good', title: 'Profit is healthy', detail: 'Income exceeds expenses by a good margin this month.' },
  ],
}

const periodSummary = {
  period: 'weekly',
  date_from: iso(-30),
  date_to: iso(0),
  total_calendar_days: 31,
  days_with_records: 28,
  missing_days_count: 3,
  is_incomplete_period: true,
  incomplete_reasons: ['3 days have no records'],
  summary: {
    total_litres: '5421.50', morning_litres: '3100.25', evening_litres: '2321.25', morning_pct: '57.2', evening_pct: '42.8',
    active_cows_count: 20, producing_cows_count: 18, avg_per_producing_cow: '10.05',
    highest_day: { date: iso(-5), total_litres: '212.50' }, lowest_day: { date: iso(-12), total_litres: '140.00' },
    previous_period_litres: '5100.00', period_change_pct: '6.3',
  },
  buckets: Array.from({ length: 12 }, (_, i) => ({
    period_key: `b${i}`, label: `Wk ${i + 1}`, morning_litres: String(100 + i * 4), evening_litres: String(80 + i * 3),
    total_litres: String(180 + i * 7), is_incomplete: false, days_recorded: 7,
  })),
  cow_performance: cows.slice(0, 20).map((c, i) => ({
    rank: i + 1, cow_id: c.id, cow_code: c.cow_code, display_name: c.display_name, breed: c.breed, status: c.status,
    morning_litres: '120.00', evening_litres: '90.00', total_litres: String(210 - i * 4), avg_per_session: '7.50', recorded_sessions: 28,
  })),
  top_performers: [] as unknown[],
  low_performers: [] as unknown[],
}
periodSummary.top_performers = periodSummary.cow_performance.slice(0, 5)
periodSummary.low_performers = periodSummary.cow_performance.slice(-5)

const page = <T,>(results: T[]) => ({ count: results.length, next: null, previous: null, results })

/** Returns the JSON body for an API path, or null for the generic empty list. */
export function respond(pathname: string): unknown {
  const p = pathname.replace(/^.*\/api/, '')
  if (p.includes('/auth/me')) return USER
  if (p.startsWith('/cows')) return page(cows)
  if (p.startsWith('/production/records/summary/daily')) {
    return { date: iso(0), morning_litres: '120.50', evening_litres: '98.25', daily_total_litres: '218.75', active_cows: 20, producing_cows: 18, missing_entries: 2, missing_morning_cows: [], missing_evening_cows: [] }
  }
  if (p.startsWith('/production/records/limits')) return { min_session_litres: '0.5', warning_session_litres: '20', max_session_litres: '45' }
  if (p.startsWith('/production/records')) return page(records)
  if (p.startsWith('/production/collections')) return page([])
  if (p.startsWith('/supply/buyers')) return page(buyers)
  if (p.startsWith('/supply/rates/current')) return { id: 1, rate_per_litre: '42.50', effective_from: iso(-90), effective_to: null, notes: 'Seasonal rate' }
  if (p.startsWith('/supply/rates')) return page([])
  if (p.startsWith('/supply/records')) return page(supply)
  if (p.startsWith('/finance/payments')) return page(payments)
  if (p.startsWith('/finance/expenses/ai/budget')) {
    return {
      month: {
        month: iso(0).slice(0, 7) + '-01',
        label: 'Dec 2026',
        days_elapsed: 22,
        days_in_month: 31,
        spent: '142000.00',
        expected_income: '200000.00',
        expected_inherited: false,
        remaining: '58000.00',
        pct_used: 71,
        projected_spend: '198000.00',
        projected_pct: 99,
        status: 'ok',
        message: 'Within expected income',
      },
      series: [
        { month: iso(-60).slice(0, 7) + '-01', label: 'Oct 2026', kind: 'actual', spent: '130000.00', expected_income: '200000.00', fitted: '128000.00', predicted: null, lower: null, upper: null },
        { month: iso(-30).slice(0, 7) + '-01', label: 'Nov 2026', kind: 'actual', spent: '138000.00', expected_income: '200000.00', fitted: '136000.00', predicted: null, lower: null, upper: null },
        { month: iso(0).slice(0, 7) + '-01', label: 'Dec 2026', kind: 'actual', spent: '142000.00', expected_income: '200000.00', fitted: '142000.00', predicted: null, lower: null, upper: null },
        { month: iso(30).slice(0, 7) + '-01', label: 'Jan 2027', kind: 'forecast', spent: null, expected_income: '200000.00', fitted: null, predicted: '148000.00', lower: '135000.00', upper: '161000.00' },
      ],
      model: { name: 'Linear trend', direction: 'stable', slope_per_month: '4000.00', r2: 0.92, months_used: 3, mae: '2000.00' },
      notes: [],
    }
  }
  if (p.startsWith('/finance/expenses/ai/insights')) return insights
  if (p.startsWith('/finance/expenses/summary')) {
    return { total: '412345.50', count: expenses.length, by_category: CATS.map((c, i) => ({ category: c, label: CAT_LABELS[i], total: String(90000 - i * 9000), count: 4 })) }
  }
  if (p.startsWith('/finance/expenses')) return page(expenses)
  if (p.startsWith('/store/products')) return page(products)
  if (p.startsWith('/store/sales/summary')) {
    return { total_revenue: '184500.00', sales_count: sales.length, pending_amount: '23400.00', by_category: [{ category: 'DAIRY', label: 'Ghee, curd & paneer', revenue: '90000', quantity: '40', sales: 8 }] }
  }
  if (p.startsWith('/store/sales')) return page(sales)
  if (p.startsWith('/analytics/dashboard')) {
    return {
      as_of_date: iso(0),
      production: { today_morning_litres: '120.50', today_evening_litres: '98.25', today_total_litres: '218.75', yesterday_total_litres: '205.00', week_total_litres: '1480.25', month_total_litres: '5421.50' },
      herd: { total_cows: 24, producing_cows: 18, dry_cows: 4, sick_cows: 2 },
      finance: { total_billed: '7842621.25', total_paid: '7100000.00', outstanding_balance: '742621.25' },
      top_cow: { cow_code: 'COW-001', display_name: 'Lakshmi Narayani Venkatasubramanian', weekly_litres: '98.50' },
    }
  }
  if (p.startsWith('/analytics/summary')) return periodSummary
  if (p.startsWith('/reports/summary')) {
    return {
      period: { date_from: iso(-30), date_to: iso(0) }, is_incomplete_period: false, incomplete_reasons: [],
      production: periodSummary.summary,
      wholesale: { total_supplied_litres: '4800.00', retained_litres: '621.50', total_billed_inr: '204000.00', total_received_inr: '180000.00', period_net_receivable_inr: '24000.00' },
    }
  }
  return page([])
}

/** Seed a signed-in session and stub the whole API. */
export async function seed(page: Page, theme: 'light' | 'dark', opts: { empty?: boolean } = {}) {
  await page.addInitScript(([user, t]) => {
    localStorage.setItem('dairytrack_user', JSON.stringify(user))
    localStorage.setItem('theme', t as string)
    localStorage.setItem('dairytrack_theme', t as string)
    document.documentElement.classList.toggle('dark', t === 'dark')
  }, [USER, theme] as const)
  // Keep tests fast and repeatable: never wait on Google Fonts.
  await page.route(/fonts\.(googleapis|gstatic)\.com/, route => route.abort())
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url())
    if (route.request().method() !== 'GET') return route.fulfill({ json: {} })
    if (opts.empty && !url.pathname.includes('/auth/me')) return route.fulfill({ json: page_empty() })
    return route.fulfill({ json: respond(url.pathname) })
  })
}
const page_empty = () => ({ count: 0, next: null, previous: null, results: [] })
