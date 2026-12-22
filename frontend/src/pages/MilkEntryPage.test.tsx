import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import MilkEntryPage from './MilkEntryPage'
import type { Cow, MilkRecord } from '../types'

const mockRecordMilkingSession = vi.fn()
const mockNavigate = vi.fn()

let mockRole: 'ADMIN' | 'RECORDER' | 'VIEWER' = 'ADMIN'
let mockCows: Cow[] = []
let mockRecords: MilkRecord[] = []

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return { ...actual, useNavigate: () => mockNavigate }
})

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, username: 'staff', role: mockRole, first_name: 'Staff', last_name: '', email: '' } }),
}))

vi.mock('../context/FarmContext', () => ({
  useFarm: () => ({
    cows: mockCows,
    records: mockRecords,
    sessionTotals: [],
    limits: { min_session_litres: 0, max_session_litres: 50, warning_session_litres: 35 },
    recordMilkingSession: mockRecordMilkingSession,
  }),
}))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <MilkEntryPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('MilkEntryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRole = 'ADMIN'
    mockCows = [
      { id: 1, cow_code: 'C001', display_name: 'Gauri', breed: 'HF', joined_on: '2025-01-01', status: 'ACTIVE', last_yield: 12 },
      { id: 2, cow_code: 'C002', display_name: 'Lakshmi', breed: 'Jersey', joined_on: '2025-01-01', status: 'ACTIVE', last_yield: 10 },
      { id: 3, cow_code: 'C003', display_name: 'Nandi', breed: 'Gir', joined_on: '2025-01-01', status: 'DRY' },
    ]
    mockRecords = []
  })

  it('renders whole-herd total card and toggles optional per-cow entry', () => {
    renderPage()
    expect(screen.getByText(/Milking Session Data Capture/i)).toBeInTheDocument()
    expect(screen.getByText(/Whole-herd milk total/i)).toBeInTheDocument()
    expect(screen.queryByText('Gauri')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /per-cow/i }))
    expect(screen.getByText('Gauri')).toBeInTheDocument()
    expect(screen.getByText('Lakshmi')).toBeInTheDocument()
    expect(screen.queryByText('Nandi')).not.toBeInTheDocument()
  })

  it('shows validation error when submitting empty per-cow entries', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /per-cow/i }))
    fireEvent.submit(screen.getByRole('button', { name: /Submit .* Session/i }).closest('form')!)
    expect(await screen.findByText(/Enter milk yield for at least one active cow/i)).toBeInTheDocument()
    expect(mockRecordMilkingSession).not.toHaveBeenCalled()
  })

  it('rejects values exceeding configured session maximum', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /per-cow/i }))
    const inputs = screen.getAllByPlaceholderText('Missing')
    fireEvent.change(inputs[0], { target: { value: '99' } })
    fireEvent.submit(screen.getByRole('button', { name: /Submit .* Session/i }).closest('form')!)
    expect(await screen.findByText(/between 0\.00 L and 50\.00 L/i)).toBeInTheDocument()
    expect(mockRecordMilkingSession).not.toHaveBeenCalled()
  })

  it('submits valid per-cow entries and displays success banner', async () => {
    mockRecordMilkingSession.mockResolvedValue(undefined)
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /per-cow/i }))
    const inputs = screen.getAllByPlaceholderText('Missing')
    fireEvent.change(inputs[0], { target: { value: '6.5' } })
    fireEvent.submit(screen.getByRole('button', { name: /Submit .* Session/i }).closest('form')!)

    await waitFor(() => expect(mockRecordMilkingSession).toHaveBeenCalledTimes(1))
    expect(mockRecordMilkingSession.mock.calls[0][2]).toEqual([{ cowId: 1, litres: 6.5 }])
    expect(await screen.findByText(/6\.50 L/)).toBeInTheDocument()
  })

  it('shows an error message when saving fails', async () => {
    mockRecordMilkingSession.mockRejectedValue(new Error('Session is locked'))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /per-cow/i }))
    const inputs = screen.getAllByPlaceholderText('Missing')
    fireEvent.change(inputs[0], { target: { value: '5' } })
    fireEvent.submit(screen.getByRole('button', { name: /Submit .* Session/i }).closest('form')!)

    expect(await screen.findByText(/Session is locked|Failed to submit/i)).toBeInTheDocument()
  })
})
