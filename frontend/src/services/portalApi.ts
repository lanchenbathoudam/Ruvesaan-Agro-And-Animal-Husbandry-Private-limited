import { apiClient } from './api'

/** Buyer portal (Phase 3.5): read-only data for the signed-in Buyer account's OWN buyer record. */
export interface PortalSummary {
  buyer: { id: number; name: string; contact_person: string; phone: string; email: string; address: string; is_active: boolean }
  summary: {
    total_supplied_litres: string
    total_billed: string
    total_paid: string
    outstanding_balance: string
    currency: string
  }
}

export interface PortalSupply {
  id: number
  supply_date: string
  session: string
  session_label: string
  quantity_litres: string
  rate_per_litre_applied: string
  total_amount: string
}

export interface PortalPayment {
  id: number
  payment_date: string
  amount: string
  method: string
  method_label: string
  reference_no: string
}

interface Paginated<T> {
  results: T[]
}

const unwrap = <T,>(data: Paginated<T> | T[]): T[] => (Array.isArray(data) ? data : data.results)

export const portalApi = {
  async me(): Promise<PortalSummary> {
    return (await apiClient.get<PortalSummary>('/portal/me/')).data
  },
  async supplies(): Promise<PortalSupply[]> {
    return unwrap((await apiClient.get<Paginated<PortalSupply> | PortalSupply[]>('/portal/supplies/', { params: { page_size: 200 } })).data)
  },
  async payments(): Promise<PortalPayment[]> {
    return unwrap((await apiClient.get<Paginated<PortalPayment> | PortalPayment[]>('/portal/payments/', { params: { page_size: 200 } })).data)
  },
}
