import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import StorePage from './StorePage'

const mockStoreApi = vi.hoisted(() => ({
  listProducts: vi.fn(),
  listSales: vi.fn(),
  salesSummary: vi.fn(),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  createSale: vi.fn(),
  adjustStock: vi.fn(),
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, username: 'admin', role: 'ADMIN', first_name: 'A', last_name: '', email: '' } }),
}))

vi.mock('../context/FarmContext', () => ({
  useFarm: () => ({ cows: [] }),
}))

vi.mock('../services/businessApi', () => ({ storeApi: mockStoreApi }))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <StorePage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('StorePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockStoreApi.listProducts.mockResolvedValue([
      {
        id: 1, name: 'Desi Cow Ghee', category: 'DAIRY', category_label: 'Dairy', unit: 'KG', unit_label: 'kg',
        unit_price: '1200.00', track_stock: true, stock_quantity: '5.00', cow: null, cow_code: null, description: '', is_active: true,
      },
    ])
    mockStoreApi.listSales.mockResolvedValue([])
    mockStoreApi.salesSummary.mockResolvedValue({
      total_revenue: '0.00', pending_amount: '0.00', sales_count: 0, by_category: [],
    })
  })

  it('loads and displays farm store products', async () => {
    renderPage()
    expect(await screen.findByText('Desi Cow Ghee')).toBeInTheDocument()
  })

  it('shows empty state when there are no products', async () => {
    mockStoreApi.listProducts.mockResolvedValue([])
    renderPage()
    expect(await screen.findByText(/No products/i)).toBeInTheDocument()
  })

  it('shows server error inside modal when saving a product fails', async () => {
    mockStoreApi.createProduct.mockRejectedValue(new Error('Duplicate product'))
    renderPage()
    await screen.findByText('Desi Cow Ghee')
    fireEvent.click(screen.getByRole('button', { name: /Add product/i }))
    const dialog = within(await screen.findByRole('dialog'))
    const form = dialog.getByRole('button', { name: /Add|Save|Create/i }).closest('form')!
    fireEvent.submit(form)
    expect(await dialog.findByText(/Could not save|Duplicate product/i)).toBeInTheDocument()
  })
})
