import { apiClient } from './api'
import type {
  CategorySuggestion,
  Expense,
  ExpenseFilters,
  ExpenseInput,
  ExpenseInsights,
  ExpenseSummary,
  BudgetOverview,
  ExpectedIncome,
  ExpectedIncomeInput,
  ParsedExpense,
  Product,
  ProductInput,
  Sale,
  SaleInput,
  SalesSummary,
} from '../types/farmBusiness'

interface PaginatedResponseLike<T> {
  results: T[]
}

function unwrap<T>(data: PaginatedResponseLike<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results
}

export const storeApi = {
  async listProducts(): Promise<Product[]> {
    const res = await apiClient.get<PaginatedResponseLike<Product> | Product[]>('/store/products/', {
      params: { page_size: 200 },
    })
    return unwrap(res.data)
  },
  async createProduct(payload: ProductInput): Promise<Product> {
    return (await apiClient.post<Product>('/store/products/', payload)).data
  },
  async updateProduct(id: number, payload: Partial<ProductInput>): Promise<Product> {
    return (await apiClient.patch<Product>(`/store/products/${id}/`, payload)).data
  },
  async restock(id: number, quantity: string): Promise<Product> {
    return (await apiClient.post<Product>(`/store/products/${id}/restock/`, { quantity })).data
  },
  async listSales(): Promise<Sale[]> {
    const res = await apiClient.get<PaginatedResponseLike<Sale> | Sale[]>('/store/sales/', {
      params: { page_size: 300 },
    })
    return unwrap(res.data)
  },
  async createSale(payload: SaleInput): Promise<Sale> {
    return (await apiClient.post<Sale>('/store/sales/', payload)).data
  },
  async updateSale(id: number, payload: Partial<Pick<SaleInput, 'payment_status' | 'notes' | 'customer_name'>>): Promise<Sale> {
    return (await apiClient.patch<Sale>(`/store/sales/${id}/`, payload)).data
  },
  async salesSummary(): Promise<SalesSummary> {
    return (await apiClient.get<SalesSummary>('/store/sales/summary/')).data
  },
}

export const expenseApi = {
  async list(filters: ExpenseFilters): Promise<Expense[]> {
    const res = await apiClient.get<PaginatedResponseLike<Expense> | Expense[]>('/finance/expenses/', {
      params: { page_size: 500, ...clean(filters) },
    })
    return unwrap(res.data)
  },
  async summary(filters: ExpenseFilters): Promise<ExpenseSummary> {
    return (await apiClient.get<ExpenseSummary>('/finance/expenses/summary/', { params: clean(filters) })).data
  },
  async create(payload: ExpenseInput): Promise<Expense> {
    return (await apiClient.post<Expense>('/finance/expenses/', payload)).data
  },
  async update(id: number, payload: Partial<ExpenseInput>): Promise<Expense> {
    return (await apiClient.patch<Expense>(`/finance/expenses/${id}/`, payload)).data
  },
  async remove(id: number): Promise<void> {
    await apiClient.delete(`/finance/expenses/${id}/`)
  },
  async aiParse(text: string): Promise<ParsedExpense[]> {
    return (await apiClient.post<{ entries: ParsedExpense[] }>('/finance/expenses/ai/parse/', { text })).data.entries
  },
  async aiCategorize(description: string): Promise<CategorySuggestion> {
    return (await apiClient.post<CategorySuggestion>('/finance/expenses/ai/categorize/', { description })).data
  },
  async aiInsights(months: number): Promise<ExpenseInsights> {
    return (await apiClient.get<ExpenseInsights>('/finance/expenses/ai/insights/', { params: { months } })).data
  },
  async budgetOverview(months = 12): Promise<BudgetOverview> {
    return (await apiClient.get<BudgetOverview>('/finance/expenses/ai/budget/', { params: { months } })).data
  },
}

export const expectedIncomeApi = {
  async list(): Promise<ExpectedIncome[]> {
    const res = await apiClient.get<PaginatedResponseLike<ExpectedIncome> | ExpectedIncome[]>('/finance/expected-income/', {
      params: { page_size: 100 },
    })
    return unwrap(res.data)
  },
  /** Saves the amount for a month; a month that already has a value is replaced. */
  async save(payload: ExpectedIncomeInput): Promise<ExpectedIncome> {
    return (await apiClient.post<ExpectedIncome>('/finance/expected-income/', payload)).data
  },
}

function clean(filters: ExpenseFilters): Record<string, string> {
  const out: Record<string, string> = {}
  Object.entries(filters).forEach(([k, v]) => {
    if (v) out[k] = v
  })
  return out
}
