// ---------- Farm Store ----------
export type ProductCategory = 'COW' | 'MILK' | 'DAIRY' | 'DUNG' | 'COMPOST' | 'OTHER'
export type ProductUnit = 'HEAD' | 'LITRE' | 'KG' | 'TRACTOR_LOAD' | 'BAG' | 'PIECE'
export type PaymentMethod = 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE'
export type PaymentStatus = 'PAID' | 'PENDING'

export const PRODUCT_CATEGORIES: { value: ProductCategory; label: string }[] = [
  { value: 'COW', label: 'Cows' },
  { value: 'MILK', label: 'Milk' },
  { value: 'DAIRY', label: 'Ghee, curd & paneer' },
  { value: 'DUNG', label: 'Cow dung' },
  { value: 'COMPOST', label: 'Compost' },
  { value: 'OTHER', label: 'Other' },
]

export const PRODUCT_UNITS: { value: ProductUnit; label: string }[] = [
  { value: 'HEAD', label: 'per animal' },
  { value: 'LITRE', label: 'per litre' },
  { value: 'KG', label: 'per kg' },
  { value: 'TRACTOR_LOAD', label: 'per tractor trolley' },
  { value: 'BAG', label: 'per bag' },
  { value: 'PIECE', label: 'per piece' },
]

export interface Product {
  id: number
  name: string
  category: ProductCategory
  category_label: string
  unit: ProductUnit
  unit_label: string
  unit_price: string
  track_stock: boolean
  stock_quantity: string
  cow: number | null
  cow_code: string | null
  cow_name: string | null
  description: string
  is_active: boolean
}

export interface ProductInput {
  name: string
  category: ProductCategory
  unit: ProductUnit
  unit_price: string
  track_stock: boolean
  stock_quantity: string
  cow: number | null
  description: string
  is_active?: boolean
}

export interface Sale {
  id: number
  product: number
  product_name: string
  product_category: ProductCategory
  product_unit: ProductUnit
  sale_date: string
  customer_name: string
  customer_phone: string
  quantity: string
  unit_price: string
  total_amount: string
  payment_method: PaymentMethod
  payment_status: PaymentStatus
  notes: string
  sold_by_name: string
}

export interface SaleInput {
  product: number
  sale_date: string
  quantity: string
  unit_price?: string
  customer_name: string
  customer_phone: string
  payment_method: PaymentMethod
  payment_status: PaymentStatus
  notes: string
}

export interface SalesSummary {
  total_revenue: string
  sales_count: number
  pending_amount: string
  by_category: { category: ProductCategory; label: string; revenue: string; quantity: string; sales: number }[]
}

// ---------- Expenses ----------
export type ExpenseCategory =
  | 'FEED' | 'VETERINARY' | 'MEDICINE' | 'EQUIPMENT' | 'LABOR' | 'UTILITIES' | 'TRANSPORT' | 'OTHER'

export const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'FEED', label: 'Feed & Fodder' },
  { value: 'VETERINARY', label: 'Veterinary / Medical' },
  { value: 'MEDICINE', label: 'Medicine & Supplements' },
  { value: 'EQUIPMENT', label: 'Equipment & Maintenance' },
  { value: 'LABOR', label: 'Labour / Wages' },
  { value: 'UTILITIES', label: 'Electricity, Water & Utilities' },
  { value: 'TRANSPORT', label: 'Transport & Fuel' },
  { value: 'OTHER', label: 'Other' },
]

export interface Expense {
  id: number
  expense_date: string
  category: ExpenseCategory
  category_label: string
  amount: string
  description: string
  vendor: string
  ai_categorized: boolean
  entered_by_name: string
}

export interface ExpenseInput {
  expense_date: string
  category: ExpenseCategory
  amount: string
  description: string
  vendor: string
  ai_categorized: boolean
}

export interface ExpenseSummary {
  total: string
  count: number
  by_category: { category: ExpenseCategory; label: string; total: string; count: number }[]
}

export interface ExpenseFilters {
  date_from?: string
  date_to?: string
  category?: string
  search?: string
}

export interface ParsedExpense {
  source_text: string
  expense_date: string
  date_assumed: boolean
  amount: string | null
  category: ExpenseCategory
  category_label: string
  confidence: number
  matched_terms: string[]
  description: string
  vendor: string
  warnings: string[]
}

export interface CategorySuggestion {
  category: ExpenseCategory
  category_label: string
  confidence: number
  matched_terms: string[]
}

export interface InsightMonth {
  month: string
  label: string
  is_current: boolean
  days_elapsed: number
  days_in_month: number
  total_expense: string
  by_category: Record<string, string>
  litres_produced: string
  cost_per_litre: string | null
  cost_per_cow: string | null
  milk_revenue: string
  store_revenue: string
  total_revenue: string
  net_profit: string
}

export interface InsightTip {
  severity: 'good' | 'info' | 'warning'
  title: string
  detail: string
}

export interface InsightAnomaly {
  id: number
  type: 'unusually_high' | 'possible_duplicate'
  date: string
  category: ExpenseCategory
  category_label: string
  amount: string
  description: string
  message: string
}

export interface ExpenseInsights {
  generated_for: string
  window_months: number
  engine: string
  summary: {
    current_month: string
    month_to_date: string
    previous_month_total: string
    projected_month_end: string | null
    next_month_forecast: string | null
    forecast_trend: 'rising' | 'falling' | 'stable' | 'unknown'
    forecast_confidence: 'none' | 'low' | 'medium' | 'high'
    forecast_by_category: { category: ExpenseCategory; label: string; amount: string }[]
    window_total: string
    average_monthly: string | null
    average_selling_rate_per_litre: string | null
    active_herd_size: number
  }
  monthly: InsightMonth[]
  category_breakdown: { category: ExpenseCategory; label: string; total: string; share_pct: number }[]
  anomalies: InsightAnomaly[]
  tips: InsightTip[]
}

// ---------- Expected income & ML spending forecast ----------
export interface ExpectedIncome {
  id: number
  month: string // YYYY-MM-01
  amount: string
  note: string
  set_by_name: string
  updated_at: string
}

export interface ExpectedIncomeInput {
  month: string // YYYY-MM-DD (any day; stored as the 1st)
  amount: string
  note?: string
}

export type BudgetStatus = 'ok' | 'warning' | 'over' | 'no_income'
export type SpendDirection = 'increasing' | 'decreasing' | 'stable' | 'unknown'

export interface BudgetSeriesPoint {
  month: string
  label: string
  kind: 'actual' | 'current' | 'forecast'
  spent: string | null
  fitted: string | null
  predicted: string | null
  lower: string | null
  upper: string | null
  expected_income: string | null
  expected_inherited: boolean
}

export interface BudgetOverview {
  generated_for: string
  currency: string
  month: {
    month: string
    label: string
    expected_income: string | null
    expected_inherited: boolean
    spent: string
    remaining: string | null
    pct_used: number | null
    projected_month_end: string | null
    projected_pct: number | null
    status: BudgetStatus
    days_elapsed: number
    days_in_month: number
    daily_allowance_left: string | null
  }
  model: {
    trained: boolean
    name: string | null
    label: string
    library: string
    n_months: number
    direction: SpendDirection
    confidence: 'high' | 'medium' | 'low' | 'none'
    cv_mae?: string
    cv_relative_error_pct?: number
    r2?: number | null
    slope_per_month?: string
    note: string | null
  }
  series: BudgetSeriesPoint[]
}
