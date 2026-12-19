import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, username: 'asha', email: 'a@b.c', role: 'BUYER', first_name: 'Asha', last_name: 'K', is_self_registered: true },
    isLoading: false,
    logout: vi.fn(),
  }),
}))
vi.mock('../services/dairyApi', () => ({
  catalogueApi: {
    list: vi.fn().mockResolvedValue([
      { id: 1, name: 'Fresh milk', category: 'MILK', category_label: 'Milk', unit_label: 'per litre', description: 'Farm fresh' },
      { id: 2, name: 'Ghee', category: 'DAIRY', category_label: 'Dairy Products', unit_label: 'per kg', description: 'Pure cow ghee' },
    ]),
  },
}))

import WelcomePage from './WelcomePage'

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/welcome']}>
        <Routes>
          <Route path="/welcome" element={<WelcomePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('WelcomePage (public Buyer/Viewer home)', () => {
  it('lists products read-only, with no prices or stock', async () => {
    renderPage()
    expect(await screen.findByText('Fresh milk')).toBeInTheDocument()
    expect(screen.getByText('Ghee')).toBeInTheDocument()
    expect(screen.queryByText(/₹|stock/i)).not.toBeInTheDocument()
  })

  it('filters by search text', async () => {
    renderPage()
    await screen.findByText('Fresh milk')
    fireEvent.change(screen.getByLabelText('Search products'), { target: { value: 'ghee' } })
    expect(screen.queryByText('Fresh milk')).not.toBeInTheDocument()
    expect(screen.getByText('Ghee')).toBeInTheDocument()
  })
})
