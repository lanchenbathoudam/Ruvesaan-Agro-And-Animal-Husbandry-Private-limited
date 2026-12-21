import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MailCheck, Pencil, Plus, UserCheck, UserX } from 'lucide-react'
import Skeleton from '../components/Skeleton'
import Modal from '../components/Modal'
import { useAuth } from '../context/AuthContext'
import { extractApiError } from '../services/api'
import { userApi } from '../services/userApi'
import { getRoleInfo } from '../utils/roles'
import type { ManagedUser, NewUserInput, UserFilters, UserRole } from '../types/users'

const inputCls = 'w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none'
const labelCls = 'block text-neutral-600 dark:text-neutral-300 font-semibold mb-1'
const ROLES: UserRole[] = ['ADMIN', 'RECORDER', 'VIEWER', 'BUYER']

const EMPTY_NEW: NewUserInput = { username: '', password: '', email: '', first_name: '', last_name: '', role: 'RECORDER' }

const fullName = (u: ManagedUser) => [u.first_name, u.last_name].filter(Boolean).join(' ') || '—'

export const UsersPage: React.FC = () => {
  const { user: me } = useAuth()
  const queryClient = useQueryClient()
  const isAdmin = me?.role === 'ADMIN'

  const [filters, setFilters] = useState<UserFilters>({})
  const listQuery = useQuery({
    queryKey: ['users', 'list', filters],
    queryFn: () => userApi.list(filters),
    enabled: isAdmin,
  })
  const users = listQuery.data ?? []
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['users'] })

  // ---- add ----
  const [addOpen, setAddOpen] = useState(false)
  const [newUser, setNewUser] = useState<NewUserInput>(EMPTY_NEW)
  const [addError, setAddError] = useState<string | null>(null)
  const create = useMutation({
    mutationFn: () => userApi.create({ ...newUser, username: newUser.username.trim(), email: newUser.email.trim() }),
    onSuccess: () => {
      setAddOpen(false)
      setNewUser(EMPTY_NEW)
      refresh()
    },
    onError: err => setAddError(extractApiError(err, 'Could not create the user.')),
  })

  // ---- edit ----
  const [editing, setEditing] = useState<ManagedUser | null>(null)
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', role: 'RECORDER' as UserRole })
  const [editError, setEditError] = useState<string | null>(null)
  const openEdit = (u: ManagedUser) => {
    setEditing(u)
    setForm({ first_name: u.first_name, last_name: u.last_name, email: u.email, role: u.role })
    setEditError(null)
  }
  const save = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error('No user selected')
      // Only send what changed, so an unchanged role never triggers a forced re-login.
      const changes: Record<string, string> = {}
      if (form.first_name !== editing.first_name) changes.first_name = form.first_name
      if (form.last_name !== editing.last_name) changes.last_name = form.last_name
      if (form.email.trim() !== editing.email) changes.email = form.email.trim()
      if (form.role !== editing.role) changes.role = form.role
      return userApi.update(editing.id, changes)
    },
    onSuccess: () => {
      setEditing(null)
      refresh()
    },
    onError: err => setEditError(extractApiError(err, 'Could not save the changes.')),
  })

  // ---- activate / deactivate ----
  const [actionError, setActionError] = useState<string | null>(null)
  const toggle = useMutation({
    mutationFn: (u: ManagedUser) => (u.is_active ? userApi.deactivate(u.id) : userApi.activate(u.id)),
    onSuccess: () => {
      setActionError(null)
      refresh()
    },
    onError: err => setActionError(extractApiError(err, 'Could not change the account status.')),
  })
  const markVerified = useMutation({
    mutationFn: (u: ManagedUser) => userApi.update(u.id, { email_verified: true }),
    onSuccess: () => {
      setActionError(null)
      refresh()
    },
    onError: err => setActionError(extractApiError(err, 'Could not mark the email as verified.')),
  })
  const confirmToggle = (u: ManagedUser) => {
    const msg = u.is_active
      ? `Deactivate ${u.username}? They will be signed out and cannot log in until reactivated.`
      : `Reactivate ${u.username}?`
    if (window.confirm(msg)) toggle.mutate(u)
  }

  if (!isAdmin) {
    return (
      <div className="glass rounded-3xl p-6 max-w-xl mx-auto text-sm text-neutral-700 dark:text-neutral-200" role="alert">
        Only a Farm Administrator can manage users.
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-neutral-900 dark:text-white">Users</h1>
          <p className="text-xs text-neutral-500">Add staff, change roles and deactivate accounts. Every change is recorded in the audit log.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setAddError(null)
            setNewUser(EMPTY_NEW)
            setAddOpen(true)
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold cursor-pointer"
        >
          <Plus size={16} /> Add user
        </button>
      </div>

      <div className="glass rounded-3xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div>
          <label htmlFor="user-search" className={labelCls}>Search</label>
          <input id="user-search" value={filters.search ?? ''} onChange={e => setFilters(f => ({ ...f, search: e.target.value }))} placeholder="Name, username or email" className={inputCls} />
        </div>
        <div>
          <label htmlFor="user-role-filter" className={labelCls}>Role</label>
          <select id="user-role-filter" value={filters.role ?? ''} onChange={e => setFilters(f => ({ ...f, role: e.target.value as UserFilters['role'] }))} className={inputCls}>
            <option value="">All roles</option>
            {ROLES.map(r => <option key={r} value={r}>{getRoleInfo(r).label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="user-status-filter" className={labelCls}>Status</label>
          <select id="user-status-filter" value={filters.is_active ?? ''} onChange={e => setFilters(f => ({ ...f, is_active: e.target.value as UserFilters['is_active'] }))} className={inputCls}>
            <option value="">All accounts</option>
            <option value="true">Active</option>
            <option value="false">Deactivated</option>
          </select>
        </div>
      </div>

      {actionError && <div role="alert" className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">{actionError}</div>}

      <div className="glass rounded-3xl p-5">
        {listQuery.isError ? (
          <div role="alert" className="text-xs text-rose-700 dark:text-rose-300 space-y-2">
            <p>{extractApiError(listQuery.error, 'Could not load users.')}</p>
            <button type="button" onClick={() => listQuery.refetch()} className="px-3 py-1.5 rounded-lg glass font-semibold cursor-pointer">Try again</button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="stack-table w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/5 dark:border-white/10 text-neutral-400 font-medium">
                  <th className="pb-3">User</th>
                  <th className="pb-3">Role</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3">Last login</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/5">
                {listQuery.isLoading && (
                  <tr><td colSpan={5} className="py-4"><Skeleton className="h-6 w-full rounded-lg" /></td></tr>
                )}
                {!listQuery.isLoading && users.length === 0 && (
                  <tr><td colSpan={5} className="py-8 text-center text-neutral-500">No users match these filters.</td></tr>
                )}
                {users.map(u => {
                  const isMe = u.id === me?.id
                  return (
                    <tr key={u.id} className="hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                      <td data-label="User" className="py-3">
                        <span className="font-semibold text-neutral-900 dark:text-white">{u.username}{isMe && <span className="ml-1 text-micro text-neutral-400">(you)</span>}</span>
                        <span className="block text-neutral-500">{fullName(u)}{u.email ? ` · ${u.email}` : ''}</span>
                      </td>
                      <td data-label="Role" className="py-3">
                        <span className="px-2.5 py-0.5 rounded-full text-micro font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">{getRoleInfo(u.role).label}</span>
                        {u.is_self_registered && <span className="block text-micro text-neutral-400">Self-registered</span>}
                        {u.is_self_registered && !u.email_verified && <span className="block text-micro text-amber-600 dark:text-amber-300">Email not verified</span>}
                      </td>
                      <td data-label="Status" className="py-3">
                        <span className={`px-2.5 py-0.5 rounded-full text-micro font-bold ${u.is_active ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'}`}>
                          {u.is_active ? 'Active' : 'Deactivated'}
                        </span>
                      </td>
                      <td data-label="Last login" className="py-3 text-neutral-600 dark:text-neutral-300">
                        {u.last_login ? new Date(u.last_login).toLocaleString('en-IN') : 'Never'}
                      </td>
                      <td data-label="Actions" className="py-3 text-right whitespace-nowrap">
                        {u.is_self_registered && !u.email_verified && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Mark ${u.username}'s email as verified? They will be able to sign in without clicking the email link.`)) markVerified.mutate(u)
                            }}
                            aria-label={`Mark ${u.username} email verified`}
                            title="Mark email as verified"
                            className="p-2 text-neutral-500 hover:text-emerald-600 cursor-pointer"
                          >
                            <MailCheck size={14} />
                          </button>
                        )}
                        <button type="button" onClick={() => openEdit(u)} aria-label={`Edit ${u.username}`} className="p-2 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer">
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={isMe && u.is_active}
                          onClick={() => confirmToggle(u)}
                          aria-label={u.is_active ? `Deactivate ${u.username}` : `Activate ${u.username}`}
                          title={isMe ? 'You cannot deactivate your own account' : undefined}
                          className="p-2 text-neutral-500 hover:text-rose-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {u.is_active ? <UserX size={14} /> : <UserCheck size={14} />}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={addOpen} onClose={() => setAddOpen(false)} title="Add user">
        <form
          onSubmit={e => {
            e.preventDefault()
            setAddError(null)
            create.mutate()
          }}
          className="space-y-4 text-xs"
        >
          {addError && <div role="alert" className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">{addError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-first" className={labelCls}>First name</label>
              <input id="new-first" value={newUser.first_name} onChange={e => setNewUser(n => ({ ...n, first_name: e.target.value }))} className={inputCls} />
            </div>
            <div>
              <label htmlFor="new-last" className={labelCls}>Last name</label>
              <input id="new-last" value={newUser.last_name} onChange={e => setNewUser(n => ({ ...n, last_name: e.target.value }))} className={inputCls} />
            </div>
          </div>
          <div>
            <label htmlFor="new-username" className={labelCls}>Username</label>
            <input id="new-username" required autoComplete="off" value={newUser.username} onChange={e => setNewUser(n => ({ ...n, username: e.target.value }))} className={inputCls} />
          </div>
          <div>
            <label htmlFor="new-email" className={labelCls}>Email</label>
            <input id="new-email" type="email" required value={newUser.email} onChange={e => setNewUser(n => ({ ...n, email: e.target.value }))} className={inputCls} />
          </div>
          <div>
            <label htmlFor="new-password" className={labelCls}>Temporary password</label>
            <input id="new-password" type="password" required autoComplete="new-password" value={newUser.password} onChange={e => setNewUser(n => ({ ...n, password: e.target.value }))} className={inputCls} />
            <p className="mt-1 text-neutral-500">At least 8 characters, not too common, not all numbers.</p>
          </div>
          <div>
            <label htmlFor="new-role" className={labelCls}>Role</label>
            <select id="new-role" value={newUser.role} onChange={e => setNewUser(n => ({ ...n, role: e.target.value as UserRole }))} className={inputCls}>
              {ROLES.map(r => <option key={r} value={r}>{getRoleInfo(r).label}</option>)}
            </select>
            <p className="mt-1 text-neutral-500">{getRoleInfo(newUser.role).access}</p>
          </div>
          <button type="submit" disabled={create.isPending} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-semibold disabled:opacity-60 cursor-pointer">
            {create.isPending ? 'Creating...' : 'Create user'}
          </button>
        </form>
      </Modal>

      <Modal isOpen={!!editing} onClose={() => setEditing(null)} title={editing ? `Edit ${editing.username}` : 'Edit user'}>
        <form
          onSubmit={e => {
            e.preventDefault()
            setEditError(null)
            save.mutate()
          }}
          className="space-y-4 text-xs"
        >
          {editError && <div role="alert" className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">{editError}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-first" className={labelCls}>First name</label>
              <input id="edit-first" value={form.first_name} onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))} className={inputCls} />
            </div>
            <div>
              <label htmlFor="edit-last" className={labelCls}>Last name</label>
              <input id="edit-last" value={form.last_name} onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))} className={inputCls} />
            </div>
          </div>
          <div>
            <label htmlFor="edit-email" className={labelCls}>Email</label>
            <input id="edit-email" type="email" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} className={inputCls} />
          </div>
          <div>
            <label htmlFor="edit-role" className={labelCls}>Role</label>
            <select
              id="edit-role"
              value={form.role}
              disabled={editing?.id === me?.id}
              onChange={e => setForm(f => ({ ...f, role: e.target.value as UserRole }))}
              className={`${inputCls} disabled:opacity-60`}
            >
              {ROLES.map(r => <option key={r} value={r}>{getRoleInfo(r).label}</option>)}
            </select>
            <p className="mt-1 text-neutral-500">
              {editing?.id === me?.id ? 'You cannot change your own role.' : getRoleInfo(form.role).access}
            </p>
            {editing && form.role !== editing.role && <p className="mt-1 text-amber-700 dark:text-amber-300">Changing the role signs this user out; they must log in again.</p>}
          </div>
          <button type="submit" disabled={save.isPending} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-semibold disabled:opacity-60 cursor-pointer">
            {save.isPending ? 'Saving...' : 'Save changes'}
          </button>
        </form>
      </Modal>
    </div>
  )
}

export default UsersPage
