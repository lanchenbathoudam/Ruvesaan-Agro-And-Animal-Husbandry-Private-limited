import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import ExpensesPage from './ExpensesPage'

const mockExpenseApi = vi.hoisted(() => ({
  list: vi.fn(),
  summary: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  aiCategorize: vi.fn(),
  aiParse: vi.fn(),
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, username: 'admin', role: 'ADMIN', first_name: 'A', last_name: '', email: '' } }),
}))

vi.mock('../components/ExpectedIncomeCard', () => ({
  default: () => <div data-testid="expected-income-card" />,
}))

vi.mock('../services/businessApi', () => ({ expenseApi: mockExpenseApi }))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ExpensesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ExpensesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockExpenseApi.list.mockResolvedValue([
      {
        id: 1, expense_date: '2026-12-15', category: 'FEED', category_label: 'Feed & Fodder',
        amount: '3500.00', description: 'Cattle feed bags', vendor: 'Kisan Agro', ai_categorized: false,
      },
    ])
    mockExpenseApi.summary.mockResolvedValue({
      total: '3500.00', count: 1, by_category: [{ category: 'FEED', label: 'Feed & Fodder', total: '3500.00' }],
    })
  })

  it('loads and displays expenses list and summary', async () => {
    renderPage()
    expect(await screen.findByText('Cattle feed bags')).toBeInTheDocument()
    expect(screen.getByText('Kisan Agro')).toBeInTheDocument()
  })

  it('shows empty state when no expenses exist', async () => {
    mockExpenseApi.list.mockResolvedValue([])
    mockExpenseApi.summary.mockResolvedValue({ total: '0.00', count: 0, by_category: [] })
    renderPage()
    expect(await screen.findByText(/No expenses/i)).toBeInTheDocument()
  })

  it('shows server error inside modal when saving an expense fails', async () => {
    mockExpenseApi.create.mockRejectedValue(new Error('Amount must be positive'))
    renderPage()
    await screen.findByText('Cattle feed bags')
    fireEvent.click(screen.getByRole('button', { name: /Add Expense/i }))
    const dialog = within(await screen.findByRole('dialog'))
    const amountInput = dialog.getByRole('spinbutton')
    fireEvent.change(amountInput, { target: { value: '100' } })
    fireEvent.submit(amountInput.closest('form')!)
    expect(await dialog.findByText(/Could not save|Amount must be positive/i)).toBeInTheDocument()
  })
})
