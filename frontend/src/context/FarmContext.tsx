import React, { createContext, useContext } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Cow,
  MilkRecord,
  SupplyRecord,
  Payment,
  Buyer,
  MilkRate,
  DashboardAnalytics,
  ProductionLimits,
} from '../types'
import {
  cowsApi,
  productionApi,
  supplyApi,
  financeApi,
  analyticsApi,
  type SessionTotal,
} from '../services/dairyApi'
import { useAuth } from './AuthContext'

interface FarmContextType {
  cows: Cow[]
  records: MilkRecord[]
  /** Whole-herd totals recorded per (date, session) */
  sessionTotals: SessionTotal[]
  /** Herd litres for a session: whole-herd total if recorded, otherwise the sum of per-cow entries */
  getSessionLitres: (date: string, session: 'MORNING' | 'EVENING') => number
  supply: SupplyRecord[]
  payments: Payment[]
  buyer: Buyer
  rate: MilkRate
  limits: ProductionLimits
  dashboardStats: DashboardAnalytics | undefined
  isLoading: boolean
  isError: boolean
  errorMessage: string | null
  refetchAll: () => void
  addCow: (cow: Omit<Cow, 'id'>) => Promise<Cow>
  updateCowStatus: (cowId: number, status: Cow['status'], notes?: string) => Promise<Cow>
  updateCow: (cowId: number, fields: Partial<Pick<Cow, 'cow_code' | 'display_name' | 'breed' | 'joined_on' | 'status' | 'notes'>>) => Promise<Cow>
  recordMilkingSession: (
    date: string,
    session: 'MORNING' | 'EVENING',
    entries: { cowId: number; litres: number }[]
  ) => Promise<void>
  updateMilkRecord: (recordId: number, quantityLitres: number, notes: string) => Promise<MilkRecord>
  recordSupply: (
    date: string,
    session: 'MORNING' | 'EVENING' | 'FULL_DAY',
    litres: number,
    notes?: string
  ) => Promise<SupplyRecord>
  recordPayment: (payment: Omit<Payment, 'id'>) => Promise<Payment>
  updateBuyer: (
    buyerId: number,
    fields: Partial<Pick<Buyer, 'name' | 'contact_person' | 'phone' | 'email' | 'address'>>
  ) => Promise<Buyer>
  saveRate: (fields: { rate_per_litre: string; effective_from: string; notes: string }) => Promise<MilkRate>
  updateSupply: (
    supplyId: number,
    fields: {
      supply_date?: string
      session?: 'MORNING' | 'EVENING' | 'FULL_DAY'
      quantity_litres?: string
      notes?: string
    }
  ) => Promise<SupplyRecord>
}

const FALLBACK_BUYER: Buyer = {
  id: 1,
  name: 'Loading Buyer...',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
  is_active: true,
}

const FALLBACK_RATE: MilkRate = {
  id: 1,
  rate_per_litre: 0,
  effective_from: '',
  effective_to: null,
  notes: '',
}

const FarmContext = createContext<FarmContextType | undefined>(undefined)

export const FarmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const enabled = Boolean(user) && !user?.is_self_registered

  const cowsQuery = useQuery({
    queryKey: ['cows'],
    queryFn: cowsApi.list,
    enabled,
  })

  const recordsQuery = useQuery({
    queryKey: ['production', 'records'],
    queryFn: () => productionApi.listRecords(),
    enabled,
  })

  const collectionsQuery = useQuery({
    queryKey: ['production', 'collections'],
    queryFn: productionApi.listCollections,
    enabled,
  })

  const supplyQuery = useQuery({
    queryKey: ['supply', 'records'],
    queryFn: supplyApi.listSupply,
    enabled,
  })

  const buyersQuery = useQuery({
    queryKey: ['supply', 'buyers'],
    queryFn: supplyApi.listBuyers,
    enabled,
  })

  const rateQuery = useQuery({
    queryKey: ['supply', 'rate', 'current'],
    queryFn: supplyApi.getCurrentRate,
    enabled,
  })

  const paymentsQuery = useQuery({
    queryKey: ['finance', 'payments'],
    queryFn: financeApi.listPayments,
    enabled,
  })

  const dashboardQuery = useQuery({
    queryKey: ['analytics', 'dashboard'],
    queryFn: analyticsApi.dashboard,
    enabled,
  })

  const limitsQuery = useQuery({
    queryKey: ['production', 'limits'],
    queryFn: productionApi.getLimits,
    enabled,
  })

  const addCowMutation = useMutation({
    mutationFn: (cow: Omit<Cow, 'id'>) => cowsApi.create(cow),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cows'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
    },
  })

  const updateCowStatusMutation = useMutation({
    mutationFn: ({ cowId, status, notes }: { cowId: number; status: Cow['status']; notes?: string }) =>
      cowsApi.updateStatus(cowId, status, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cows'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
    },
  })

  const updateCowMutation = useMutation({
    mutationFn: ({ cowId, fields }: { cowId: number; fields: Partial<Pick<Cow, 'cow_code' | 'display_name' | 'breed' | 'joined_on' | 'status' | 'notes'>> }) =>
      cowsApi.update(cowId, fields),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cows'] })
      queryClient.invalidateQueries({ queryKey: ['production'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
    },
  })

  const batchSessionMutation = useMutation({
    mutationFn: (payload: {
      date: string
      session: 'MORNING' | 'EVENING'
      entries: { cowId: number; litres: number }[]
    }) =>
      productionApi.submitBatchSession({
        production_date: payload.date,
        session: payload.session,
        entries: payload.entries.map(e => ({
          cow_id: e.cowId,
          quantity_litres: e.litres.toFixed(2),
        })),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['production'] })
      queryClient.invalidateQueries({ queryKey: ['cows'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
    },
  })

  const updateMilkRecordMutation = useMutation({
    mutationFn: ({ recordId, quantityLitres, notes }: { recordId: number; quantityLitres: number; notes: string }) =>
      productionApi.updateRecord(recordId, {
        quantity_litres: quantityLitres.toFixed(2),
        notes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['production'] })
      queryClient.invalidateQueries({ queryKey: ['cows'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
    },
  })

  const invalidateSupply = () => {
    queryClient.invalidateQueries({ queryKey: ['supply'] })
    queryClient.invalidateQueries({ queryKey: ['finance'] })
    queryClient.invalidateQueries({ queryKey: ['analytics'] })
  }

  const updateBuyerMutation = useMutation({
    mutationFn: ({ buyerId, fields }: { buyerId: number; fields: Parameters<typeof supplyApi.updateBuyer>[1] }) =>
      supplyApi.updateBuyer(buyerId, fields),
    onSuccess: invalidateSupply,
  })

  const saveRateMutation = useMutation({
    mutationFn: (fields: { rate_per_litre: string; effective_from: string; notes: string }) => {
      const current = rateQuery.data
      return current && current.effective_from
        ? supplyApi.updateRate(current.id, fields)
        : supplyApi.createRate(fields)
    },
    onSuccess: invalidateSupply,
  })

  const updateSupplyMutation = useMutation({
    mutationFn: ({ supplyId, fields }: { supplyId: number; fields: Parameters<typeof supplyApi.updateSupply>[1] }) =>
      supplyApi.updateSupply(supplyId, fields),
    onSuccess: invalidateSupply,
  })

  const createSupplyMutation = useMutation({
    mutationFn: (payload: {
      buyer: number
      date: string
      session: 'MORNING' | 'EVENING' | 'FULL_DAY'
      litres: number
      notes?: string
    }) =>
      supplyApi.createSupply({
        buyer: payload.buyer,
        supply_date: payload.date,
        session: payload.session,
        quantity_litres: payload.litres.toFixed(2),
        notes: payload.notes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supply'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
    },
  })

  const createPaymentMutation = useMutation({
    mutationFn: (payment: Omit<Payment, 'id'>) =>
      financeApi.createPayment({
        buyer: payment.buyer_id,
        payment_date: payment.payment_date,
        amount: payment.amount.toFixed(2),
        method: payment.method,
        reference_no: payment.reference_no,
        notes: payment.notes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance'] })
      queryClient.invalidateQueries({ queryKey: ['analytics'] })
    },
  })

  const cows = cowsQuery.data ?? []
  const records = recordsQuery.data ?? []
  const sessionTotals = collectionsQuery.data ?? []
  const getSessionLitres = (date: string, session: 'MORNING' | 'EVENING') => {
    const measured = sessionTotals.find(t => t.date === date && t.session === session)
    if (measured) return measured.litres
    return records
      .filter(r => r.production_date === date && r.session === session)
      .reduce((sum, r) => sum + r.quantity_litres, 0)
  }
  const supply = supplyQuery.data ?? []
  const payments = paymentsQuery.data ?? []
  const buyers = buyersQuery.data ?? []
  const activeBuyer = buyers.find(b => b.is_active) ?? buyers[0] ?? FALLBACK_BUYER
  const rate = rateQuery.data ?? FALLBACK_RATE

  const isLoading =
    cowsQuery.isLoading ||
    recordsQuery.isLoading ||
    supplyQuery.isLoading ||
    paymentsQuery.isLoading ||
    buyersQuery.isLoading

  const firstError =
    cowsQuery.error ||
    recordsQuery.error ||
    supplyQuery.error ||
    paymentsQuery.error ||
    buyersQuery.error

  const isError = Boolean(firstError)
  const errorMessage = firstError instanceof Error ? firstError.message : null

  const refetchAll = () => {
    queryClient.invalidateQueries()
  }

  const addCow = (cow: Omit<Cow, 'id'>) => addCowMutation.mutateAsync(cow)

  const updateCowStatus = (cowId: number, status: Cow['status'], notes?: string) =>
    updateCowStatusMutation.mutateAsync({ cowId, status, notes })

  const updateCow = (cowId: number, fields: Partial<Pick<Cow, 'cow_code' | 'display_name' | 'breed' | 'joined_on' | 'status' | 'notes'>>) =>
    updateCowMutation.mutateAsync({ cowId, fields })

  const recordMilkingSession = async (
    date: string,
    session: 'MORNING' | 'EVENING',
    entries: { cowId: number; litres: number }[]
  ) => {
    await batchSessionMutation.mutateAsync({ date, session, entries })
  }

  const updateMilkRecord = (recordId: number, quantityLitres: number, notes: string) =>
    updateMilkRecordMutation.mutateAsync({ recordId, quantityLitres, notes })

  const recordSupply = (
    date: string,
    session: 'MORNING' | 'EVENING' | 'FULL_DAY',
    litres: number,
    notes?: string
  ) =>
    createSupplyMutation.mutateAsync({
      buyer: activeBuyer.id,
      date,
      session,
      litres,
      notes,
    })

  const recordPayment = (payment: Omit<Payment, 'id'>) =>
    createPaymentMutation.mutateAsync(payment)

  const updateBuyer = (buyerId: number, fields: Parameters<typeof supplyApi.updateBuyer>[1]) =>
    updateBuyerMutation.mutateAsync({ buyerId, fields })

  const saveRate = (fields: { rate_per_litre: string; effective_from: string; notes: string }) =>
    saveRateMutation.mutateAsync(fields)

  const updateSupply = (supplyId: number, fields: Parameters<typeof supplyApi.updateSupply>[1]) =>
    updateSupplyMutation.mutateAsync({ supplyId, fields })

  const limits: ProductionLimits = limitsQuery.data ?? {
    min_session_litres: 0,
    warning_session_litres: 20,
    max_session_litres: 45,
  }

  return (
    <FarmContext.Provider
      value={{
        cows,
        records,
        sessionTotals,
        getSessionLitres,
        supply,
        payments,
        buyer: activeBuyer,
        rate,
        limits,
        dashboardStats: dashboardQuery.data,
        isLoading,
        isError,
        errorMessage,
        refetchAll,
        addCow,
        updateCowStatus,
        updateCow,
        recordMilkingSession,
        updateMilkRecord,
        recordSupply,
        recordPayment,
        updateBuyer,
        saveRate,
        updateSupply,
      }}
    >
      {children}
    </FarmContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useFarm = () => {
  const ctx = useContext(FarmContext)
  if (!ctx) throw new Error('useFarm must be used within FarmProvider')
  return ctx
}
