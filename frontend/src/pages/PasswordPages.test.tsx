import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AxiosError } from 'axios'

vi.mock('../services/passwordApi', async () => {
  const actual = await vi.importActual<typeof import('../services/passwordApi')>('../services/passwordApi')
  return { ...actual, passwordApi: { change: vi.fn(), requestReset: vi.fn(), confirmReset: vi.fn() } }
})
vi.mock('../components/AuthShell', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))

import { passwordApi } from '../services/passwordApi'
import ForgotPasswordPage from './ForgotPasswordPage'
import ResetPasswordPage from './ResetPasswordPage'
import ChangePasswordCard from '../components/ChangePasswordCard'

const api = vi.mocked(passwordApi)
const axiosError = (data: unknown) =>
  new AxiosError('bad', '400', undefined, undefined, { status: 400, data, statusText: 'Bad', headers: {}, config: {} as never })

const LoginProbe = () => <div>login-page:{JSON.stringify(useLocation().state)}</div>

describe('ForgotPasswordPage', () => {
  beforeEach(() => Object.values(api).forEach(fn => fn.mockReset()))
  const setup = () =>
    render(
      <MemoryRouter initialEntries={['/forgot-password']}>
        <Routes><Route path="/forgot-password" element={<ForgotPasswordPage />} /></Routes>
      </MemoryRouter>,
    )

  it('sends the email and shows the generic confirmation', async () => {
    api.requestReset.mockResolvedValue('If an account uses that email address, a reset link has been sent.')
    setup()
    expect(screen.getByRole('button', { name: /send reset link/i })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: ' ravi@farm.in ' } })
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }))
    expect(await screen.findByRole('status')).toHaveTextContent(/reset link has been sent/i)
    expect(api.requestReset).toHaveBeenCalledWith('ravi@farm.in')
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })

  it('shows an error when the request fails', async () => {
    api.requestReset.mockRejectedValue(axiosError({ detail: 'Request was throttled. Expected available in 3000 seconds.' }))
    setup()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.in' } })
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/throttled/i)
  })
})

describe('ResetPasswordPage', () => {
  beforeEach(() => Object.values(api).forEach(fn => fn.mockReset()))
  const setup = (url: string) =>
    render(
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/login" element={<LoginProbe />} />
          <Route path="/forgot-password" element={<div>forgot-page</div>} />
        </Routes>
      </MemoryRouter>,
    )
  const fill = (a: string, b: string) => {
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: a } })
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: b } })
  }

  it('rejects an incomplete link', () => {
    setup('/reset-password?uid=abc')
    expect(screen.getByRole('alert')).toHaveTextContent(/incomplete/i)
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument()
  })

  it('blocks mismatching passwords without calling the server', () => {
    setup('/reset-password?uid=abc&token=xyz')
    fill('Brand-New!Pass-2027', 'different')
    fireEvent.click(screen.getByRole('button', { name: /set new password/i }))
    expect(screen.getByRole('alert')).toHaveTextContent(/do not match/i)
    expect(api.confirmReset).not.toHaveBeenCalled()
  })

  it('submits uid, token and password then goes to login with a notice flag', async () => {
    api.confirmReset.mockResolvedValue('Password updated.')
    setup('/reset-password?uid=abc&token=xyz')
    fill('Brand-New!Pass-2027', 'Brand-New!Pass-2027')
    fireEvent.click(screen.getByRole('button', { name: /set new password/i }))
    await waitFor(() => expect(api.confirmReset).toHaveBeenCalledWith('abc', 'xyz', 'Brand-New!Pass-2027'))
    expect(await screen.findByText(/login-page:.*passwordReset/)).toBeInTheDocument()
  })

  it('shows validator messages cleanly and offers a new link when expired', async () => {
    api.confirmReset.mockRejectedValueOnce(axiosError({ new_password: ['This password is too common.', 'This password is entirely numeric.'] }))
    setup('/reset-password?uid=abc&token=xyz')
    fill('12345678', '12345678')
    fireEvent.click(screen.getByRole('button', { name: /set new password/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This password is too common. This password is entirely numeric.')
    expect(screen.queryByText(/new_password:/)).not.toBeInTheDocument()

    api.confirmReset.mockRejectedValueOnce(axiosError({ detail: 'This reset link is invalid or has expired. Request a new one.' }))
    fireEvent.click(screen.getByRole('button', { name: /set new password/i }))
    fireEvent.click(await screen.findByRole('link', { name: /request a new link/i }))
    expect(await screen.findByText('forgot-page')).toBeInTheDocument()
  })
})

describe('ChangePasswordCard', () => {
  beforeEach(() => Object.values(api).forEach(fn => fn.mockReset()))
  const fill = (o: string, n: string, c: string) => {
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: o } })
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: n } })
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: c } })
  }

  it('changes the password and clears the form', async () => {
    api.change.mockResolvedValue()
    render(<ChangePasswordCard />)
    fill('Old!Passw0rd-2026', 'Brand-New!Pass-2027', 'Brand-New!Pass-2027')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    await waitFor(() => expect(api.change).toHaveBeenCalledWith('Old!Passw0rd-2026', 'Brand-New!Pass-2027'))
    expect(await screen.findByRole('status')).toHaveTextContent(/password changed/i)
    expect(screen.getByLabelText('Current password')).toHaveValue('')
  })

  it('does not call the server when the confirmation differs', () => {
    render(<ChangePasswordCard />)
    fill('Old!Passw0rd-2026', 'Brand-New!Pass-2027', 'oops')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/do not match/i)
    expect(api.change).not.toHaveBeenCalled()
  })

  it('shows a wrong-current-password error and keeps what was typed', async () => {
    api.change.mockRejectedValue(axiosError({ old_password: ['Your current password is incorrect.'] }))
    render(<ChangePasswordCard />)
    fill('wrong', 'Brand-New!Pass-2027', 'Brand-New!Pass-2027')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Your current password is incorrect.')
    expect(screen.getByLabelText('New password')).toHaveValue('Brand-New!Pass-2027')
  })
})
