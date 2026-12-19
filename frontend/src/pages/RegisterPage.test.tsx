import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('../services/dairyApi', () => ({
  authApi: { register: vi.fn() },
}))

import { authApi } from '../services/dairyApi'
import RegisterPage from './RegisterPage'
import { ThemeProvider } from '../context/ThemeContext'

const register = vi.mocked(authApi.register)

function renderPage() {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<div>login screen</div>} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  )
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function fillValidForm() {
  type('First name', 'Asha')
  type('Username', 'asha_k')
  type('Email address', 'asha@example.com')
  type('Password', 'Str0ng!Pass-2026')
  type('Confirm password', 'Str0ng!Pass-2026')
}

describe('RegisterPage', () => {
  beforeEach(() => {
    register.mockReset()
    localStorage.clear()
  })

  it('blocks sign-up until the terms are accepted', async () => {
    renderPage()
    fillValidForm()
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))
    expect(await screen.findByText(/must accept the terms/i)).toBeInTheDocument()
    expect(register).not.toHaveBeenCalled()
  })

  it('sends the chosen role and consent, then goes to login', async () => {
    register.mockResolvedValue(undefined)
    renderPage()
    fillValidForm()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))
    await waitFor(() => expect(register).toHaveBeenCalledTimes(1))
    expect(register.mock.calls[0][0]).toMatchObject({
      username: 'asha_k',
      role: 'BUYER',
      accept_terms: true,
    })
    expect(await screen.findByText('login screen')).toBeInTheDocument()
  })

  it('rejects mismatched passwords', async () => {
    renderPage()
    fillValidForm()
    type('Confirm password', 'different-pass-1')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))
    expect(await screen.findByText(/do not match/i)).toBeInTheDocument()
    expect(register).not.toHaveBeenCalled()
  })
})
