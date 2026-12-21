import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError } from 'axios'

vi.mock('../services/emailVerificationApi', async () => {
  const actual = await vi.importActual<typeof import('../services/emailVerificationApi')>('../services/emailVerificationApi')
  return { ...actual, emailVerificationApi: { verify: vi.fn(), resend: vi.fn() } }
})
vi.mock('../components/AuthShell', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
vi.mock('../context/AuthContext', () => ({ useAuth: vi.fn() }))

import { EmailNotVerifiedError, emailVerificationApi } from '../services/emailVerificationApi'
import { useAuth } from '../context/AuthContext'
import VerifyEmailPage from './VerifyEmailPage'
import { LoginPage } from './LoginPage'

const api = vi.mocked(emailVerificationApi)
const axiosError = (data: unknown) =>
  new AxiosError('bad', '400', undefined, undefined, { status: 400, data, statusText: 'Bad', headers: {}, config: {} as never })

function renderVerify(url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/login" element={<div>login-page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('VerifyEmailPage', () => {
  beforeEach(() => Object.values(api).forEach(fn => fn.mockReset()))

  it('verifies the token from the link and offers sign in', async () => {
    api.verify.mockResolvedValue({ detail: 'Email verified. You can now sign in.', already_verified: false })
    renderVerify('/verify-email?token=abc123')
    expect(await screen.findByText('Email verified. You can now sign in.')).toBeInTheDocument()
    expect(api.verify).toHaveBeenCalledWith('abc123')
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toBeInTheDocument()
  })

  it('shows the server message for an expired link', async () => {
    api.verify.mockRejectedValue(axiosError({ detail: 'This verification link is invalid or has expired. Request a new one from the sign-in page.' }))
    renderVerify('/verify-email?token=old')
    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid or has expired/i)
    expect(screen.getByRole('link', { name: /request a new link/i })).toBeInTheDocument()
  })

  it('does not call the server when the link has no token', () => {
    renderVerify('/verify-email')
    expect(screen.getByRole('alert')).toHaveTextContent(/incomplete/i)
    expect(api.verify).not.toHaveBeenCalled()
  })
})

describe('Login when the email is not verified', () => {
  const login = vi.fn()
  beforeEach(() => {
    Object.values(api).forEach(fn => fn.mockReset())
    login.mockReset()
    vi.mocked(useAuth).mockReturnValue({ user: null, isLoading: false, loginWithCredentials: login, logout: vi.fn() } as never)
  })
  const renderLogin = (state?: unknown) =>
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
        <Routes><Route path="/login" element={<LoginPage />} /></Routes>
      </MemoryRouter>,
    )
  const submit = () => {
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'asha' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Str0ng!Pass-2026' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /i agree/i }))
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))
  }

  it('offers to resend the link and confirms when it is sent', async () => {
    login.mockRejectedValue(new EmailNotVerifiedError('Please verify your email address first.'))
    api.resend.mockResolvedValue('If an unverified account matches, a new verification link has been sent.')
    renderLogin()
    submit()
    expect(await screen.findByText(/please verify your email address first/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /resend verification email/i }))
    await waitFor(() => expect(api.resend).toHaveBeenCalledWith({ username: 'asha' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/new verification link has been sent/i)
    expect(screen.queryByRole('button', { name: /resend verification email/i })).not.toBeInTheDocument()
  })

  it('does not show the resend button for an ordinary wrong password', async () => {
    login.mockRejectedValue(new Error('Invalid username or password.'))
    renderLogin()
    submit()
    expect(await screen.findByText('Invalid username or password.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /resend verification email/i })).not.toBeInTheDocument()
  })

  it('tells a new sign-up where the verification link went', () => {
    renderLogin({ registered: true, email: 'asha@example.com' })
    expect(screen.getByRole('status')).toHaveTextContent(/verification link to asha@example\.com/i)
  })
})
