import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AxiosError } from 'axios'

let currentUser: Record<string, unknown> | null = null
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: currentUser, isLoading: false, logout: vi.fn() }),
}))
const portal = vi.hoisted(() => ({ me: vi.fn(), supplies: vi.fn(), payments: vi.fn() }))
vi.mock('../services/portalApi', () => ({ portalApi: portal }))

import PortalPage from './PortalPage'

const buyerUser = { id: 1, username: 'bob', role: 'BUYER', first_name: 'Bob', last_name: 'D', is_self_registered: false }

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/portal']}>
        <Routes>
          <Route path="/portal" element={<PortalPage />} />
          <Route path="/dashboard" element={<p>staff dashboard</p>} />
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('PortalPage (buyer portal)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    currentUser = buyerUser
  })

  it('shows the buyer their own balance, supplies and payments', async () => {
    portal.me.mockResolvedValue({
      buyer: { id: 1, name: 'Bob Dairy', contact_person: '', phone: '', email: '', address: '', is_active: true },
      summary: { total_supplied_litres: '15.00', total_billed: '600.00', total_paid: '100.00', outstanding_balance: '500.00', currency: 'INR' },
    })
    portal.supplies.mockResolvedValue([
      { id: 1, supply_date: '2026-12-01', session: 'FULL_DAY', session_label: 'Full Day Combined', quantity_litres: '10.00', rate_per_litre_applied: '40.00', total_amount: '400.00' },
    ])
    portal.payments.mockResolvedValue([
      { id: 1, payment_date: '2026-12-03', amount: '100.00', method: 'UPI', method_label: 'UPI / Mobile Payment', reference_no: 'UTR1' },
    ])
    renderPage()
    expect(await screen.findByText(/Bob Dairy/)).toBeInTheDocument()
    expect(await screen.findByText('₹500.00')).toBeInTheDocument()
    expect(await screen.findByText('Full Day Combined')).toBeInTheDocument()
    expect(await screen.findByText('UTR1')).toBeInTheDocument()
  })

  it('explains when the account is not linked to a buyer yet', async () => {
    portal.me.mockRejectedValue(new AxiosError('nf', '404', undefined, undefined, { status: 404 } as never))
    renderPage()
    expect(await screen.findByText(/not linked to a buyer yet/i)).toBeInTheDocument()
    expect(portal.supplies).not.toHaveBeenCalled()
  })

  it('shows an error with retry when loading fails', async () => {
    portal.me.mockRejectedValue(new AxiosError('boom', '500', undefined, undefined, { status: 500 } as never))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load your account/i)
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })

  it('sends non-buyer accounts away without calling the portal API', () => {
    currentUser = { ...buyerUser, role: 'ADMIN' }
    renderPage()
    expect(screen.getByText('staff dashboard')).toBeInTheDocument()
    expect(portal.me).not.toHaveBeenCalled()
  })

  it('sends signed-out visitors to login', () => {
    currentUser = null
    renderPage()
    expect(screen.getByText('login page')).toBeInTheDocument()
  })
})
