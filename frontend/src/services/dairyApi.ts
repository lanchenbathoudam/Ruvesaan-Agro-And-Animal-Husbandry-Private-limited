import { apiClient } from './api'
import {
  AnalyticsPeriod,
  Buyer,
  Cow,
  CowHistoryItem,
  CowStatus,
  DailyProductionSummary,
  DashboardAnalytics,
  MilkRate,
  MilkRecord,
  PaginatedResponse,
  Payment,
  PeriodAnalyticsResponse,
  ProductionLimits,
  SupplyRecord,
  User,
} from '../types'
import { todayLocalISO } from '../utils/format'

// Helper to unwrap paginated or plain array DRF responses
export interface SessionTotal {
  date: string
  session: 'MORNING' | 'EVENING'
  litres: number
}

interface RawCollection {
  collection_date: string
  session: 'MORNING' | 'EVENING'
  measured_total_litres?: string | number | null
}

function unwrapResults<T>(data: PaginatedResponse<T> | T[]): T[] {
  return Array.isArray(data) ? data : data.results
}

// Raw API DTO types
interface RawCow {
  id: number
  cow_code: string
  display_name: string
  breed: string
  status: CowStatus
  joined_on: string
  notes?: string
  days_in_herd?: number
  last_production_litres?: string
  weekly_avg_litres?: string
}

interface RawMilkRecord {
  id: number
  cow: number
  cow_code: string
  cow_name: string
  production_date: string
  session: 'MORNING' | 'EVENING'
  quantity_litres: string | number
  notes?: string
  entered_by_name?: string
  created_at?: string
}

interface RawBuyer {
  id: number
  name: string
  contact_person?: string
  phone?: string
  email?: string
  address?: string
  is_active: boolean
  total_supplied_litres?: string
  total_billed_amount?: string
  linked_user_id?: number | null
  linked_username?: string | null
}

interface RawMilkRate {
  id?: number
  rate_per_litre: string | number
  effective_from: string | null
  effective_to?: string | null
  notes?: string
  is_configured?: boolean
}

interface RawSupplyRecord {
  id: number
  buyer: number
  buyer_name: string
  supply_date: string
  session: 'MORNING' | 'EVENING' | 'FULL_DAY'
  quantity_litres: string | number
  rate_per_litre_applied: string | number
  total_amount: string | number
  notes?: string
}

interface RawPayment {
  id: number
  buyer: number
  buyer_name?: string
  payment_date: string
  amount: string | number
  method: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE'
  reference_no?: string
  notes?: string
}

// Mappers
const mapCow = (raw: RawCow): Cow => ({
  id: raw.id,
  cow_code: raw.cow_code,
  display_name: raw.display_name,
  breed: raw.breed,
  joined_on: raw.joined_on,
  status: raw.status,
  notes: raw.notes || '',
  last_yield: Number(raw.last_production_litres || 0),
  weekly_avg_litres: Number(raw.weekly_avg_litres || 0),
  days_in_lactation: raw.days_in_herd || 0,
})

const mapMilkRecord = (raw: RawMilkRecord): MilkRecord => ({
  id: raw.id,
  cow_id: raw.cow,
  cow_code: raw.cow_code,
  cow_name: raw.cow_name,
  production_date: raw.production_date,
  session: raw.session,
  quantity_litres: Number(raw.quantity_litres),
  notes: raw.notes || '',
  entered_by: raw.entered_by_name || 'Staff',
  created_at: raw.created_at,
})

const mapBuyer = (raw: RawBuyer): Buyer => ({
  id: raw.id,
  name: raw.name,
  contact_person: raw.contact_person || '',
  phone: raw.phone || '',
  email: raw.email || '',
  address: raw.address || '',
  is_active: raw.is_active,
  total_supplied_litres: Number(raw.total_supplied_litres || 0),
  total_billed_amount: Number(raw.total_billed_amount || 0),
  linked_user_id: raw.linked_user_id ?? null,
  linked_username: raw.linked_username ?? null,
})

const mapMilkRate = (raw: RawMilkRate): MilkRate => ({
  id: raw.id ?? 0,
  rate_per_litre: Number(raw.rate_per_litre),
  effective_from: raw.effective_from ?? '',
  effective_to: raw.effective_to ?? null,
  notes: raw.notes || '',
  is_configured: raw.is_configured !== false,
})

const mapSupplyRecord = (raw: RawSupplyRecord): SupplyRecord => ({
  id: raw.id,
  buyer_id: raw.buyer,
  buyer_name: raw.buyer_name,
  supply_date: raw.supply_date,
  session: raw.session,
  quantity_litres: Number(raw.quantity_litres),
  rate_per_litre_applied: Number(raw.rate_per_litre_applied),
  total_amount: Number(raw.total_amount),
  notes: raw.notes || '',
})

const mapPayment = (raw: RawPayment): Payment => ({
  id: raw.id,
  buyer_id: raw.buyer,
  buyer_name: raw.buyer_name,
  payment_date: raw.payment_date,
  amount: Number(raw.amount),
  method: raw.method,
  reference_no: raw.reference_no || '',
  notes: raw.notes || '',
})

export interface LoginResponse {
  access: string
  refresh: string
  user: {
    id: number
    username: string
    email: string
    name: string
    role: 'ADMIN' | 'RECORDER' | 'VIEWER' | 'BUYER'
    is_self_registered?: boolean
  }
}

export interface RegisterPayload {
  username: string
  email: string
  first_name: string
  last_name: string
  password: string
  role: 'VIEWER' | 'BUYER'
  accept_terms: boolean
}

export const authApi = {
  async login(username: string, password: string): Promise<LoginResponse> {
    const res = await apiClient.post<LoginResponse>('/auth/login/', { username, password })
    return res.data
  },
  async register(payload: RegisterPayload): Promise<void> {
    await apiClient.post('/auth/register/', payload)
  },
  async logout(refreshToken: string | null): Promise<void> {
    await apiClient.post('/auth/logout/', { refresh: refreshToken })
  },
  async me(): Promise<User> {
    const res = await apiClient.get<User>('/auth/me/')
    return res.data
  },
}

export interface CatalogueItem {
  id: number
  name: string
  category: string
  category_label: string
  unit_label: string
  description: string
}

export const catalogueApi = {
  /** Read-only product list that public Buyer/Viewer accounts are allowed to see. */
  async list(): Promise<CatalogueItem[]> {
    const res = await apiClient.get<PaginatedResponse<CatalogueItem> | CatalogueItem[]>('/store/catalogue/?page_size=200')
    return unwrapResults(res.data)
  },
}

export const cowsApi = {
  async list(): Promise<Cow[]> {
    const res = await apiClient.get<PaginatedResponse<RawCow> | RawCow[]>('/cows/?page_size=200')
    return unwrapResults(res.data).map(mapCow)
  },
  async create(payload: Omit<Cow, 'id'>): Promise<Cow> {
    const res = await apiClient.post<RawCow>('/cows/', {
      cow_code: payload.cow_code,
      display_name: payload.display_name,
      breed: payload.breed,
      joined_on: payload.joined_on,
      status: payload.status,
      notes: payload.notes || '',
    })
    return mapCow(res.data)
  },
  async updateStatus(id: number, status: CowStatus, notes?: string): Promise<Cow> {
    const body: Record<string, string> = { status }
    if (notes !== undefined) body.notes = notes
    const res = await apiClient.patch<RawCow>(`/cows/${id}/`, body)
    return mapCow(res.data)
  },
  async update(id: number, fields: Partial<Pick<Cow, 'cow_code' | 'display_name' | 'breed' | 'joined_on' | 'status' | 'notes'>>): Promise<Cow> {
    const res = await apiClient.patch<RawCow>(`/cows/${id}/`, fields)
    return mapCow(res.data)
  },
  async history(id: number, dateFrom?: string, dateTo?: string): Promise<CowHistoryItem[]> {
    const params: Record<string, string> = {}
    if (dateFrom) params.date_from = dateFrom
    if (dateTo) params.date_to = dateTo
    const res = await apiClient.get<Array<{
      id: number
      production_date: string
      session: 'MORNING' | 'EVENING'
      quantity_litres: string | number
      notes?: string
      recorded_at: string
    }>>(`/cows/${id}/history/`, { params })
    return res.data.map(item => ({
      ...item,
      quantity_litres: Number(item.quantity_litres),
    }))
  },
}

export const productionApi = {
  async listRecords(params?: {
    date_from?: string
    date_to?: string
    cow?: number
    session?: string
    production_date?: string
  }): Promise<MilkRecord[]> {
    const res = await apiClient.get<PaginatedResponse<RawMilkRecord> | RawMilkRecord[]>(
      '/production/records/',
      { params: { page_size: 500, ...params } }
    )
    return unwrapResults(res.data).map(mapMilkRecord)
  },
  async listCollections(): Promise<SessionTotal[]> {
    const res = await apiClient.get<PaginatedResponse<RawCollection> | RawCollection[]>(
      '/production/collections/',
      { params: { page_size: 500 } }
    )
    const out: SessionTotal[] = []
    unwrapResults(res.data).forEach(c => {
      // Field is absent until the backend migration has been applied; treat as "not recorded".
      const n = c.measured_total_litres == null ? NaN : parseFloat(String(c.measured_total_litres))
      if (!isNaN(n)) out.push({ date: c.collection_date, session: c.session, litres: n })
    })
    return out
  },
  async setSessionTotal(payload: {
    collection_date: string
    session: 'MORNING' | 'EVENING'
    measured_total_litres: string | null
  }) {
    const res = await apiClient.post('/production/collections/set-total/', payload)
    return res.data
  },
  async submitBatchSession(payload: {
    production_date: string
    session: 'MORNING' | 'EVENING'
    notes?: string
    entries: { cow_id: number; quantity_litres: string }[]
  }) {
    const res = await apiClient.post<{
      detail: string
      collection_id: number
      production_date: string
      session: string
      total_litres: string
      cow_count: number
    }>('/production/records/batch-session/', payload)
    return res.data
  },
  async updateRecord(id: number, payload: { quantity_litres: string; notes: string }): Promise<MilkRecord> {
    const res = await apiClient.patch<RawMilkRecord>(`/production/records/${id}/`, payload)
    return mapMilkRecord(res.data)
  },
  async getDailySummary(date: string): Promise<DailyProductionSummary> {
    const res = await apiClient.get<DailyProductionSummary>('/production/records/summary/daily/', {
      params: { date },
    })
    return res.data
  },
  async getLimits(): Promise<ProductionLimits> {
    const res = await apiClient.get<{
      min_session_litres: string
      warning_session_litres: string
      max_session_litres: string
    }>('/production/records/limits/')
    return {
      min_session_litres: Number(res.data.min_session_litres),
      warning_session_litres: Number(res.data.warning_session_litres),
      max_session_litres: Number(res.data.max_session_litres),
    }
  },
}

export const supplyApi = {
  async listBuyers(): Promise<Buyer[]> {
    const res = await apiClient.get<PaginatedResponse<RawBuyer> | RawBuyer[]>('/supply/buyers/?page_size=50')
    return unwrapResults(res.data).map(mapBuyer)
  },
  /** Admin only: let a BUYER account see this buyer's own data in the buyer portal. */
  async linkBuyerUser(buyerId: number, userId: number): Promise<Buyer> {
    const res = await apiClient.post<RawBuyer>(`/supply/buyers/${buyerId}/link-user/`, { user: userId })
    return mapBuyer(res.data)
  },
  async unlinkBuyerUser(buyerId: number): Promise<Buyer> {
    const res = await apiClient.post<RawBuyer>(`/supply/buyers/${buyerId}/unlink-user/`)
    return mapBuyer(res.data)
  },
  async getCurrentRate(): Promise<MilkRate> {
    const res = await apiClient.get<RawMilkRate>('/supply/rates/current/')
    return mapMilkRate(res.data)
  },
  async listSupply(): Promise<SupplyRecord[]> {
    const res = await apiClient.get<PaginatedResponse<RawSupplyRecord> | RawSupplyRecord[]>(
      '/supply/records/?page_size=200'
    )
    return unwrapResults(res.data).map(mapSupplyRecord)
  },
  async createSupply(payload: {
    buyer: number
    supply_date: string
    session: 'MORNING' | 'EVENING' | 'FULL_DAY'
    quantity_litres: string
    notes?: string
  }): Promise<SupplyRecord> {
    const res = await apiClient.post<RawSupplyRecord>('/supply/records/', payload)
    return mapSupplyRecord(res.data)
  },
  async updateBuyer(
    id: number,
    fields: Partial<Pick<Buyer, 'name' | 'contact_person' | 'phone' | 'email' | 'address'>>
  ): Promise<Buyer> {
    const res = await apiClient.patch<RawBuyer>(`/supply/buyers/${id}/`, fields)
    return mapBuyer(res.data)
  },
  async updateRate(
    id: number,
    fields: { rate_per_litre?: string; effective_from?: string; notes?: string }
  ): Promise<MilkRate> {
    const res = await apiClient.patch<RawMilkRate>(`/supply/rates/${id}/`, fields)
    return mapMilkRate(res.data)
  },
  async createRate(fields: { rate_per_litre: string; effective_from: string; notes?: string }): Promise<MilkRate> {
    const res = await apiClient.post<RawMilkRate>('/supply/rates/', fields)
    return mapMilkRate(res.data)
  },
  async updateSupply(
    id: number,
    fields: {
      supply_date?: string
      session?: 'MORNING' | 'EVENING' | 'FULL_DAY'
      quantity_litres?: string
      notes?: string
    }
  ): Promise<SupplyRecord> {
    const res = await apiClient.patch<RawSupplyRecord>(`/supply/records/${id}/`, fields)
    return mapSupplyRecord(res.data)
  },
}

export const financeApi = {
  async listPayments(): Promise<Payment[]> {
    const res = await apiClient.get<PaginatedResponse<RawPayment> | RawPayment[]>(
      '/finance/payments/?page_size=200'
    )
    return unwrapResults(res.data).map(mapPayment)
  },
  async createPayment(payload: {
    buyer: number
    payment_date: string
    amount: string
    method: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE'
    reference_no: string
    notes?: string
  }): Promise<Payment> {
    const res = await apiClient.post<RawPayment>('/finance/payments/', payload)
    return mapPayment(res.data)
  },
}

export const analyticsApi = {
  async dashboard(): Promise<DashboardAnalytics> {
    const res = await apiClient.get<DashboardAnalytics>('/analytics/dashboard/')
    return res.data
  },
  async periodSummary(params: {
    period: AnalyticsPeriod
    date_from?: string
    date_to?: string
    cow?: number
    session?: string
  }): Promise<PeriodAnalyticsResponse> {
    const res = await apiClient.get<PeriodAnalyticsResponse>('/analytics/summary/', { params })
    return res.data
  },
}

export const reportsApi = {
  async summary(params: {
    date_from?: string
    date_to?: string
    cow?: number
    session?: string
    period?: AnalyticsPeriod
  }) {
    const res = await apiClient.get('/reports/summary/', { params })
    return res.data as {
      period: { date_from: string; date_to: string }
      is_incomplete_period: boolean
      incomplete_reasons: string[]
      production: PeriodAnalyticsResponse['summary']
      wholesale: {
        total_supplied_litres: string
        retained_litres: string
        total_billed_inr: string
        total_received_inr: string
        period_net_receivable_inr: string
      }
    }
  },
  async downloadPDF(params: {
    date_from?: string
    date_to?: string
    cow?: number
    session?: string
    period?: AnalyticsPeriod
  }): Promise<void> {
    const res = await apiClient.get('/reports/pdf/', {
      params,
      responseType: 'blob',
    })
    triggerBlobDownload(res.data, `dairytrack_report_${params.date_from || 'all'}_${params.date_to || 'now'}.pdf`)
  },
  async downloadExcel(params: {
    date_from?: string
    date_to?: string
    cow?: number
    session?: string
    period?: AnalyticsPeriod
  }): Promise<void> {
    const res = await apiClient.get('/reports/excel/', {
      params,
      responseType: 'blob',
    })
    triggerBlobDownload(res.data, `dairytrack_workbook_${params.date_from || 'all'}_${params.date_to || 'now'}.xlsx`)
  },
  async downloadProductionCSV(dateFrom?: string, dateTo?: string): Promise<void> {
    const res = await apiClient.get('/reports/production/csv/', {
      params: { date_from: dateFrom, date_to: dateTo },
      responseType: 'blob',
    })
    triggerBlobDownload(res.data, `dairytrack_production_${todayLocalISO()}.csv`)
  },
  async downloadSupplyCSV(dateFrom?: string, dateTo?: string): Promise<void> {
    const res = await apiClient.get('/reports/supply/csv/', {
      params: { date_from: dateFrom, date_to: dateTo },
      responseType: 'blob',
    })
    triggerBlobDownload(res.data, `dairytrack_supply_${todayLocalISO()}.csv`)
  },
}

function triggerBlobDownload(data: BlobPart, filename: string) {
  const url = window.URL.createObjectURL(new Blob([data]))
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}
