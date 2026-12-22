import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import MilkRecordsPage from './MilkRecordsPage'
import type { MilkRecord } from '../types'

const mockUpdateMilkRecord = vi.fn()
let mockRecords: MilkRecord[] = []

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, username: 'admin', role: 'ADMIN', first_name: 'Admin', last_name: '', email: '' } }),
}))

vi.mock('../context/FarmContext', () => ({
  useFarm: () => ({
    cows: [{ id: 1, cow_code: 'C001', display_name: 'Gauri', breed: 'HF', joined_on: '2025-01-01', status: 'ACTIVE' }],
    records: mockRecords,
    limits: { min_session_litres: 0, max_session_litres: 50 },
    updateMilkRecord: mockUpdateMilkRecord,
  }),
}))

vi.mock('../services/dairyApi', () => ({
  productionApi: {
    getDailySummary: vi.fn().mockResolvedValue({
      date: '2026-12-22',
      morning_total_litres: '10.00',
      evening_total_litres: '0.00',
      combined_total_litres: '10.00',
      active_cows: 1,
      morning_recorded: 1,
      evening_recorded: 0,
      missing_morning: [],
      missing_evening: [],
    }),
  },
}))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MilkRecordsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('MilkRecordsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRecords = [
      { id: 10, cow_id: 1, cow_code: 'C001', cow_name: 'Gauri', production_date: '2026-12-20', session: 'MORNING', quantity_litres: 10, notes: 'Normal' },
    ]
  })

  it('loads milk records and displays totals', () => {
    renderPage()
    expect(screen.getByText('C001')).toBeInTheDocument()
    expect(screen.getByText('Gauri')).toBeInTheDocument()
    expect(screen.getAllByText(/10\.00 L/).length).toBeGreaterThan(0)
  })

  it('validates correction modal quantity and required audit reason', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Correct|Edit/i }))
    const dialog = within(await screen.findByRole('dialog'))
    const qtyInput = dialog.getByRole('spinbutton')
    const form = qtyInput.closest('form')!

    fireEvent.change(qtyInput, { target: { value: '99' } })
    fireEvent.submit(form)
    expect(await dialog.findByText(/between 0\.00 and 50\.00/i)).toBeInTheDocument()

    fireEvent.change(qtyInput, { target: { value: '12' } })
    const reasonInput = dialog.getByRole('textbox')
    fireEvent.change(reasonInput, { target: { value: '   ' } })
    fireEvent.submit(form)
    expect(await dialog.findByText(/audit reason/i)).toBeInTheDocument()
    expect(mockUpdateMilkRecord).not.toHaveBeenCalled()
  })

  it('submits a valid record correction and displays API errors', async () => {
    mockUpdateMilkRecord.mockRejectedValueOnce(new Error('Record is locked'))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Correct|Edit/i }))
    const dialog = within(await screen.findByRole('dialog'))
    const qtyInput = dialog.getByRole('spinbutton')
    const form = qtyInput.closest('form')!

    fireEvent.change(qtyInput, { target: { value: '12' } })
    fireEvent.change(dialog.getByRole('textbox'), { target: { value: 'Scale recalibration' } })
    fireEvent.submit(form)
    expect(await dialog.findByText(/Record is locked|Failed to save/i)).toBeInTheDocument()

    mockUpdateMilkRecord.mockResolvedValueOnce(undefined)
    fireEvent.submit(form)
    await waitFor(() => expect(mockUpdateMilkRecord).toHaveBeenCalledWith(10, 12, 'Scale recalibration'))
  })
})
