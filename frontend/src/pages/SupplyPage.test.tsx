import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import SupplyPage from './SupplyPage'
import type { MilkRate } from '../types'

const mockRecordSupply = vi.fn()
const mockUpdateBuyer = vi.fn()
const mockSaveRate = vi.fn()
const mockUpdateSupply = vi.fn()

let mockRole: 'ADMIN' | 'RECORDER' | 'VIEWER' = 'ADMIN'
let mockRate: MilkRate = { id: 1, rate_per_litre: 42, effective_from: '2026-01-01', is_configured: true }

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, username: 'u', role: mockRole, first_name: 'U', last_name: '', email: '' } }),
}))

vi.mock('../components/BuyerPortalLink', () => ({
  default: () => <div data-testid="buyer-portal-link" />,
}))

vi.mock('../context/FarmContext', () => ({
  useFarm: () => ({
    buyer: { id: 1, name: 'Mother Dairy', contact_person: 'Suresh', phone: '9999999999', email: 'b@farm.in', address: 'Delhi', is_active: true },
    rate: mockRate,
    records: [
      { id: 1, cow_id: 1, cow_code: 'C001', cow_name: 'Gauri', production_date: '2026-12-10', session: 'MORNING', quantity_litres: 50 },
    ],
    supply: [
      { id: 1, buyer_id: 1, buyer_name: 'Mother Dairy', supply_date: '2026-12-10', session: 'FULL_DAY', quantity_litres: 40, rate_per_litre_applied: 42, total_amount: 1680 },
    ],
    recordSupply: mockRecordSupply,
    updateBuyer: mockUpdateBuyer,
    saveRate: mockSaveRate,
    updateSupply: mockUpdateSupply,
  }),
}))

describe('SupplyPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRole = 'ADMIN'
    mockRate = { id: 1, rate_per_litre: 42, effective_from: '2026-01-01', is_configured: true }
  })

  it('loads buyer details, contract rate, and dispatch records', () => {
    render(<SupplyPage />)
    expect(screen.getAllByText(/Mother Dairy/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/₹42\.00/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/40\.00 L/).length).toBeGreaterThan(0)
  })

  it('warns when no milk rate is configured yet', () => {
    mockRate = { id: 0, rate_per_litre: 0, effective_from: '', is_configured: false }
    render(<SupplyPage />)
    expect(screen.getByText(/No milk rate|contract rate/i)).toBeInTheDocument()
  })

  it('validates supply quantity must be positive', async () => {
    render(<SupplyPage />)
    fireEvent.click(screen.getByRole('button', { name: /Log Daily Supply Dispatch/i }))
    const dialog = within(await screen.findByRole('dialog'))
    const qtyInput = dialog.getByRole('spinbutton')
    fireEvent.change(qtyInput, { target: { value: '0' } })
    fireEvent.submit(qtyInput.closest('form')!)
    expect(await dialog.findByText(/greater than zero/i)).toBeInTheDocument()
    expect(mockRecordSupply).not.toHaveBeenCalled()
  })

  it('submits a valid supply dispatch and shows server errors on failure', async () => {
    const err = new AxiosError('x', '400', undefined, undefined, { status: 400, data: { detail: 'No milk rate configured for this date.' } } as never)
    mockRecordSupply.mockRejectedValueOnce(err)
    render(<SupplyPage />)
    fireEvent.click(screen.getByRole('button', { name: /Log Daily Supply Dispatch/i }))
    const dialog = within(await screen.findByRole('dialog'))
    const qtyInput = dialog.getByRole('spinbutton')
    fireEvent.change(qtyInput, { target: { value: '25' } })
    fireEvent.submit(qtyInput.closest('form')!)
    expect(await dialog.findByText(/No milk rate configured/i)).toBeInTheDocument()

    mockRecordSupply.mockResolvedValueOnce(undefined)
    fireEvent.submit(qtyInput.closest('form')!)
    await waitFor(() => expect(mockRecordSupply).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
