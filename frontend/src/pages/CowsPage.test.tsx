import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { AxiosError } from 'axios'
import CowsPage from './CowsPage'
import type { Cow } from '../types'

const mockAddCow = vi.fn()
const mockUpdateCow = vi.fn()
const mockUpdateCowStatus = vi.fn()
let mockRole: 'ADMIN' | 'RECORDER' | 'VIEWER' = 'ADMIN'
let mockCows: Cow[] = []

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, username: 'u', role: mockRole, first_name: 'U', last_name: '', email: '' } }),
}))

vi.mock('../context/FarmContext', () => ({
  useFarm: () => ({
    cows: mockCows,
    addCow: mockAddCow,
    updateCow: mockUpdateCow,
    updateCowStatus: mockUpdateCowStatus,
  }),
}))

vi.mock('../services/dairyApi', () => ({
  cowsApi: { history: vi.fn().mockResolvedValue({ cow: {}, summary: { total_litres: '0', average_litres: '0', record_count: 0 }, records: [] }) },
}))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CowsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('CowsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRole = 'ADMIN'
    mockCows = [
      { id: 1, cow_code: 'C001', display_name: 'Gauri', breed: 'HF Cross', joined_on: '2025-01-01', status: 'ACTIVE', last_yield: 12 },
      { id: 2, cow_code: 'C002', display_name: 'Sita', breed: 'Gir', joined_on: '2025-02-01', status: 'SICK', last_yield: 5 },
    ]
  })

  it('lists cows and filters by search query', () => {
    renderPage()
    expect(screen.getByText('Gauri')).toBeInTheDocument()
    expect(screen.getByText('Sita')).toBeInTheDocument()

    fireEvent.change(screen.getByPlaceholderText(/Search by tag/i), { target: { value: 'Gir' } })
    expect(screen.queryByText('Gauri')).not.toBeInTheDocument()
    expect(screen.getByText('Sita')).toBeInTheDocument()
  })

  it('shows empty state when no cows match filter', () => {
    renderPage()
    fireEvent.change(screen.getByPlaceholderText(/Search by tag/i), { target: { value: 'ZZZ-NONEXISTENT' } })
    expect(screen.queryByText('Gauri')).not.toBeInTheDocument()
    expect(screen.queryByText('Sita')).not.toBeInTheDocument()
  })

  it('validates required cow tag/name and shows server error when registration fails', async () => {
    const err = new AxiosError('dup', '400', undefined, undefined, { status: 400, data: { cow_code: ['A cow with this tag already exists.'] } } as never)
    mockAddCow.mockRejectedValueOnce(err)
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Register New Cow/i }))
    const dialog = within(await screen.findByRole('dialog'))
    const form = dialog.getByRole('button', { name: /Save Cow/i }).closest('form')!
    fireEvent.submit(form)
    expect(mockAddCow).not.toHaveBeenCalled()

    fireEvent.change(dialog.getByPlaceholderText(/COW-016/i), { target: { value: 'C001' } })
    fireEvent.change(dialog.getByPlaceholderText(/Ganga II/i), { target: { value: 'Dup' } })
    fireEvent.submit(form)
    expect(await dialog.findByText(/already exists/i)).toBeInTheDocument()

    mockAddCow.mockResolvedValueOnce(undefined)
    fireEvent.submit(form)
    await waitFor(() => expect(mockAddCow).toHaveBeenCalledTimes(2))
  })
})
