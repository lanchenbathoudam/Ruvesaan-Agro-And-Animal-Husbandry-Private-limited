import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../services/businessApi', () => ({
  expenseApi: { budgetOverview: vi.fn() },
  expectedIncomeApi: { save: vi.fn() },
}))

import { expenseApi, expectedIncomeApi } from '../services/businessApi'
import ExpectedIncomeCard from './ExpectedIncomeCard'
import type { BudgetOverview } from '../types/farmBusiness'

const overview = (over: Partial<BudgetOverview['month']> = {}, trained = true): BudgetOverview => ({
  generated_for: '2026-12-21',
  currency: 'INR',
  month: {
    month: '2026-12', label: 'December 2026', expected_income: '80000.00', expected_inherited: false,
    spent: '20000.00', remaining: '60000.00', pct_used: 25, projected_month_end: '48000.00', projected_pct: 60,
    status: 'ok', days_elapsed: 21, days_in_month: 31, daily_allowance_left: '6000.00', ...over,
  },
  model: trained
    ? { trained: true, name: 'linear', label: 'Linear trend (least squares)', library: 'scikit-learn', n_months: 8,
        direction: 'increasing', confidence: 'medium', cv_relative_error_pct: 4.2, note: null }
    : { trained: false, name: null, label: 'Not enough history', library: 'scikit-learn', n_months: 1,
        direction: 'unknown', confidence: 'none', note: 'Needs at least 3 completed months of expenses to learn a trend (1 so far).' },
  series: [],
})

// jsdom has no ResizeObserver, which Recharts' ResponsiveContainer needs.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverStub)

const get = vi.mocked(expenseApi.budgetOverview)

function renderCard(props: { compact?: boolean; canEdit?: boolean } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ExpectedIncomeCard {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ExpectedIncomeCard', () => {
  beforeEach(() => {
    get.mockReset()
    vi.mocked(expectedIncomeApi.save).mockReset()
  })

  it('shows spending against expected income and the ML trend direction', async () => {
    get.mockResolvedValue(overview())
    renderCard()
    expect(await screen.findByText('Spending is increasing')).toBeInTheDocument()
    expect(screen.getByText('₹80,000')).toBeInTheDocument()
    expect(screen.getByText('₹20,000')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /expected income spent/i })).toHaveAttribute('aria-valuenow', '25')
  })

  it('says how much the month is over expected income', async () => {
    get.mockResolvedValue(overview({ status: 'over', spent: '90000.00', remaining: '-10000.00', pct_used: 112.5 }))
    renderCard()
    expect(await screen.findByText(/Over by/i)).toBeInTheDocument()
    expect(screen.getByText(/above expected income/i)).toBeInTheDocument()
  })

  it('asks for expected income when none is set, and explains when the model has too little history', async () => {
    get.mockResolvedValue(overview({ expected_income: null, remaining: null, pct_used: null, status: 'no_income' }, false))
    renderCard({ canEdit: true })
    expect(await screen.findByText(/Set how much income you expect/i)).toBeInTheDocument()
    expect(screen.getByText(/Needs at least 3 completed months/i)).toBeInTheDocument()
  })

  it('saves a new expected income for the chosen month', async () => {
    get.mockResolvedValue(overview({ expected_income: null, remaining: null, pct_used: null, status: 'no_income' }))
    vi.mocked(expectedIncomeApi.save).mockResolvedValue({} as never)
    renderCard({ canEdit: true })
    fireEvent.click(await screen.findByRole('button', { name: /set expected income/i }))
    fireEvent.change(screen.getByLabelText(/expected income \(₹\)/i), { target: { value: '85000' } })
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))
    await waitFor(() => expect(expectedIncomeApi.save).toHaveBeenCalled())
    expect(vi.mocked(expectedIncomeApi.save).mock.calls[0][0]).toMatchObject({ amount: '85000' })
  })

  it('hides the edit button for read-only roles and renders nothing in compact mode if the API refuses', async () => {
    get.mockResolvedValue(overview())
    renderCard({ canEdit: false })
    await screen.findByText('Spending is increasing')
    expect(screen.queryByRole('button', { name: /expected income/i })).not.toBeInTheDocument()
  })

  it('renders nothing in compact mode when the API refuses access', async () => {
    get.mockRejectedValue(new Error('403'))
    const { container } = renderCard({ compact: true })
    await waitFor(() => expect(get).toHaveBeenCalled())
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})
