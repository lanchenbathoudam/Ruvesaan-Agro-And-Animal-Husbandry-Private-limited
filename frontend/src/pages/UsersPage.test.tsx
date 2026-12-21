import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError } from 'axios'

vi.mock('../services/userApi', () => ({
  userApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), deactivate: vi.fn(), activate: vi.fn() },
}))
vi.mock('../context/AuthContext', () => ({ useAuth: vi.fn() }))

import { userApi } from '../services/userApi'
import { useAuth } from '../context/AuthContext'
import UsersPage from './UsersPage'
import type { ManagedUser } from '../types/users'

const mk = (over: Partial<ManagedUser>): ManagedUser => ({
  id: 1, username: 'boss', email: 'boss@farm.in', first_name: 'Big', last_name: 'Boss', role: 'ADMIN',
  is_active: true, is_self_registered: false, email_verified: true, date_joined: '2026-01-01T00:00:00Z', last_login: null, ...over,
})
const BOSS = mk({})
const REC = mk({ id: 2, username: 'rec', first_name: 'Ravi', last_name: '', email: 'rec@farm.in', role: 'RECORDER' })
const OLD = mk({ id: 3, username: 'old', role: 'VIEWER', is_active: false })
const NEWBIE = mk({ id: 4, username: 'newbie', role: 'BUYER', is_self_registered: true, email_verified: false })

const list = vi.mocked(userApi.list)
const asUser = (role: string, id = 1) =>
  vi.mocked(useAuth).mockReturnValue({ user: { id, username: 'boss', email: '', role, first_name: '', last_name: '' } } as never)

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <UsersPage />
    </QueryClientProvider>,
  )
}

describe('UsersPage', () => {
  beforeEach(() => {
    Object.values(userApi).forEach(fn => vi.mocked(fn).mockReset())
    list.mockResolvedValue([BOSS, REC, OLD])
    asUser('ADMIN')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  it('tells non-admins they have no access and never loads users', () => {
    asUser('RECORDER', 2)
    renderPage()
    expect(screen.getByRole('alert')).toHaveTextContent(/only a farm administrator/i)
    expect(list).not.toHaveBeenCalled()
  })

  it('lists users with role and status labels', async () => {
    renderPage()
    expect(await screen.findByText('rec')).toBeInTheDocument()
    expect(screen.getAllByText('Milking Recorder').length).toBeGreaterThan(0)
    expect(within(screen.getByRole('table')).getByText('Deactivated')).toBeInTheDocument()
    expect(screen.getByText('(you)')).toBeInTheDocument()
  })

  it('does not let an admin deactivate their own account', async () => {
    renderPage()
    await screen.findByText('rec')
    expect(screen.getByRole('button', { name: 'Deactivate boss' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Deactivate rec' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Activate old' })).toBeEnabled()
  })

  it('deactivates after confirmation and skips when cancelled', async () => {
    vi.mocked(userApi.deactivate).mockResolvedValue({ ...REC, is_active: false })
    renderPage()
    await screen.findByText('rec')
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate rec' }))
    expect(userApi.deactivate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate rec' }))
    await waitFor(() => expect(userApi.deactivate).toHaveBeenCalledWith(2))
  })

  it('shows the server message when a status change is refused', async () => {
    const err = new AxiosError('x', '400', undefined, undefined, { status: 400, data: { non_field_errors: ['This is the last active administrator.'] } } as never)
    vi.mocked(userApi.deactivate).mockRejectedValue(err)
    renderPage()
    await screen.findByText('rec')
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate rec' }))
    expect(await screen.findByText(/last active administrator/i)).toBeInTheDocument()
  })

  it('lets an admin mark a self-registered email as verified', async () => {
    list.mockResolvedValue([BOSS, NEWBIE])
    vi.mocked(userApi.update).mockResolvedValue({ ...NEWBIE, email_verified: true })
    renderPage()
    expect(await screen.findByText('Email not verified')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark boss email verified' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mark newbie email verified' }))
    await waitFor(() => expect(userApi.update).toHaveBeenCalledWith(4, { email_verified: true }))
  })

  it('reactivates a deactivated user', async () => {
    vi.mocked(userApi.activate).mockResolvedValue({ ...OLD, is_active: true })
    renderPage()
    await screen.findByText('old')
    fireEvent.click(screen.getByRole('button', { name: 'Activate old' }))
    await waitFor(() => expect(userApi.activate).toHaveBeenCalledWith(3))
  })

  it('creates a user from the dialog', async () => {
    vi.mocked(userApi.create).mockResolvedValue(mk({ id: 9, username: 'newbie' }))
    renderPage()
    await screen.findByText('rec')
    fireEvent.click(screen.getByRole('button', { name: /add user/i }))
    const dialog = await screen.findByRole('dialog')
    const d = within(dialog)
    fireEvent.change(d.getByLabelText('Username'), { target: { value: ' newbie ' } })
    fireEvent.change(d.getByLabelText('Email'), { target: { value: 'n@farm.in' } })
    fireEvent.change(d.getByLabelText('Temporary password'), { target: { value: 'Str0ng!Pass-2026' } })
    fireEvent.change(d.getByLabelText('Role'), { target: { value: 'VIEWER' } })
    fireEvent.click(d.getByRole('button', { name: 'Create user' }))
    await waitFor(() => expect(userApi.create).toHaveBeenCalled())
    expect(vi.mocked(userApi.create).mock.calls[0][0]).toMatchObject({
      username: 'newbie', email: 'n@farm.in', password: 'Str0ng!Pass-2026', role: 'VIEWER',
    })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows the server error when creating fails and keeps the dialog open', async () => {
    const err = new AxiosError('x', '400', undefined, undefined, { status: 400, data: { password: ['This password is too common.'] } } as never)
    vi.mocked(userApi.create).mockRejectedValue(err)
    renderPage()
    await screen.findByText('rec')
    fireEvent.click(screen.getByRole('button', { name: /add user/i }))
    const d = within(await screen.findByRole('dialog'))
    fireEvent.change(d.getByLabelText('Username'), { target: { value: 'x1' } })
    fireEvent.change(d.getByLabelText('Email'), { target: { value: 'x@farm.in' } })
    fireEvent.change(d.getByLabelText('Temporary password'), { target: { value: 'password' } })
    fireEvent.click(d.getByRole('button', { name: 'Create user' }))
    expect(await d.findByText(/too common/i)).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('edits a role and sends only the changed field', async () => {
    vi.mocked(userApi.update).mockResolvedValue({ ...REC, role: 'VIEWER' })
    renderPage()
    await screen.findByText('rec')
    fireEvent.click(screen.getByRole('button', { name: 'Edit rec' }))
    const d = within(await screen.findByRole('dialog'))
    fireEvent.change(d.getByLabelText('Role'), { target: { value: 'VIEWER' } })
    expect(d.getByText(/signs this user out/i)).toBeInTheDocument()
    fireEvent.click(d.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(userApi.update).toHaveBeenCalledWith(2, { role: 'VIEWER' }))
  })

  it('locks the role selector when editing yourself', async () => {
    renderPage()
    await screen.findByText('rec')
    fireEvent.click(screen.getByRole('button', { name: 'Edit boss' }))
    const d = within(await screen.findByRole('dialog'))
    expect(d.getByLabelText('Role')).toBeDisabled()
    expect(d.getByText(/cannot change your own role/i)).toBeInTheDocument()
  })

  it('passes search, role and status filters to the API', async () => {
    renderPage()
    await screen.findByText('rec')
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'rav' } })
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'RECORDER' } })
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'false' } })
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ search: 'rav', role: 'RECORDER', is_active: 'false' }))
  })

  it('shows an error with a retry button when loading fails', async () => {
    list.mockRejectedValueOnce(new Error('boom'))
    renderPage()
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument()
    list.mockResolvedValue([BOSS])
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByText('boss')).toBeInTheDocument()
  })
})
