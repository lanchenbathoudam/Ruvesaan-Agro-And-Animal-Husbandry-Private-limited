import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import PaymentsPage from './PaymentsPage'

const mockRecordPayment = vi.fn()
let mockRole: 'ADMIN' | 'RECORDER' | 'VIEWER' = 'ADMIN'

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, username: 'u', role: mockRole, first_name: 'U', last_name: '', email: '' } }),
}))

vi.mock('../context/FarmContext', () => ({
  useFarm: () => ({
    buyer: { id: 1, name: 'Amul Cooperative', contact_person: 'Ravi', phone: '', email: '', address: '', is_active: true },
    supply: [
      { id: 1, buyer_id: 1, buyer_name: 'Amul Cooperative', supply_date: '2026-12-01', session: 'FULL_DAY', quantity_litres: 100, rate_per_litre_applied: 42, total_amount: 4200 },
    ],
    payments: [
      { id: 1, buyer_id: 1, payment_date: '2026-12-02', amount: 1200, method: 'UPI', reference_no: 'UTR-1001', notes: 'Part' },
    ],
    recordPayment: mockRecordPayment,
  }),
}))

describe('PaymentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRole = 'ADMIN'
  })

  it('loads buyer totals and payment ledger rows', () => {
    render(<PaymentsPage />)
    expect(screen.getByText(/Buyer Payments & Settlement Ledger/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Amul Cooperative/).length).toBeGreaterThan(0)
    expect(screen.getByText('UTR-1001')).toBeInTheDocument()
    expect(screen.getByText(/₹4,200\.00/)).toBeInTheDocument()
    expect(screen.getAllByText(/₹1,200\.00/).length).toBeGreaterThan(0)
    expect(screen.getByText(/₹3,000\.00/)).toBeInTheDocument()
  })

  it('hides Record Remittance button for read-only viewers', () => {
    mockRole = 'VIEWER'
    render(<PaymentsPage />)
    expect(screen.queryByRole('button', { name: /Record Remittance/i })).not.toBeInTheDocument()
  })

  it('validates that payment amount must be greater than zero', async () => {
    render(<PaymentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /Record Remittance/i }))
    const dialog = within(await screen.findByRole('dialog'))
    const amountInput = dialog.getByRole('spinbutton')
    fireEvent.change(amountInput, { target: { value: '0' } })
    fireEvent.submit(amountInput.closest('form')!)
    expect(await dialog.findByText(/greater than zero/i)).toBeInTheDocument()
    expect(mockRecordPayment).not.toHaveBeenCalled()
  })

  it('submits a valid payment and closes the modal', async () => {
    mockRecordPayment.mockResolvedValue(undefined)
    render(<PaymentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /Record Remittance/i }))
    const dialog = within(await screen.findByRole('dialog'))
    const amountInput = dialog.getByRole('spinbutton')
    fireEvent.change(amountInput, { target: { value: '1500' } })
    fireEvent.change(dialog.getByPlaceholderText(/UTR-994102941/i), { target: { value: 'UTR-2002' } })
    fireEvent.submit(amountInput.closest('form')!)

    await waitFor(() => expect(mockRecordPayment).toHaveBeenCalledTimes(1))
    expect(mockRecordPayment.mock.calls[0][0]).toMatchObject({ amount: 1500, reference_no: 'UTR-2002', method: 'BANK_TRANSFER' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows the server error when saving a payment fails', async () => {
    const err = new AxiosError('bad', '400', undefined, undefined, { status: 400, data: { payment_date: ['Future date not allowed.'] } } as never)
    mockRecordPayment.mockRejectedValue(err)
    render(<PaymentsPage />)
    fireEvent.click(screen.getByRole('button', { name: /Record Remittance/i }))
    const dialog = within(await screen.findByRole('dialog'))
    const amountInput = dialog.getByRole('spinbutton')
    fireEvent.change(amountInput, { target: { value: '500' } })
    fireEvent.submit(amountInput.closest('form')!)
    expect(await dialog.findByText(/Future date not allowed/i)).toBeInTheDocument()
  })
})
