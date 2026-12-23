import { useI18n } from '../context/I18nContext'
import React, { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import Skeleton from '../components/Skeleton'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Plus, Sparkles, Trash2, Pencil, Wand2, BrainCircuit, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { extractApiError } from '../services/api'
import { expenseApi } from '../services/businessApi'
import Modal from '../components/Modal'
import ConfirmDialog from '../components/ConfirmDialog'
import QueryStateError from '../components/QueryStateError'
import ExpectedIncomeCard from '../components/ExpectedIncomeCard'
import { inr, monthStartISO, todayISO } from '../utils/format'
import {
  EXPENSE_CATEGORIES,
  type Expense,
  type ExpenseCategory,
  type ExpenseFilters,
  type ExpenseInput,
  type ParsedExpense,
} from '../types/farmBusiness'

const inputCls = 'w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none'
const labelCls = 'block text-neutral-600 dark:text-neutral-300 font-semibold mb-1'

const EMPTY: ExpenseInput = {
  expense_date: todayISO(),
  category: 'FEED',
  amount: '',
  description: '',
  vendor: '',
  ai_categorized: false,
}

interface Draft extends ParsedExpense {
  key: number
}

export const ExpensesPage: React.FC = () => {
  const { tx } = useI18n()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const canWrite = user?.role === 'ADMIN' || user?.role === 'RECORDER'

  const [filters, setFilters] = useState<ExpenseFilters>({ date_from: monthStartISO(), date_to: todayISO() })
  const listQuery = useQuery({ queryKey: ['expenses', 'list', filters], queryFn: () => expenseApi.list(filters) })
  const summaryQuery = useQuery({ queryKey: ['expenses', 'summary', filters], queryFn: () => expenseApi.summary(filters) })
  const expenses = listQuery.data ?? []
  const summary = summaryQuery.data

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['expenses'] })
    queryClient.invalidateQueries({ queryKey: ['expense-insights'] })
    queryClient.invalidateQueries({ queryKey: ['expense-budget'] })
  }

  // ---------- manual add / edit ----------
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Expense | null>(null)
  const [form, setForm] = useState<ExpenseInput>(EMPTY)
  const [error, setError] = useState<string | null>(null)
  const [suggestion, setSuggestion] = useState<string | null>(null)
  const categoryTouched = useRef(false)

  const openNew = () => {
    setEditing(null)
    setForm({ ...EMPTY, expense_date: todayISO() })
    setError(null)
    setSuggestion(null)
    categoryTouched.current = false
    setOpen(true)
  }
  const openEdit = (e: Expense) => {
    setEditing(e)
    setForm({
      expense_date: e.expense_date,
      category: e.category,
      amount: e.amount,
      description: e.description,
      vendor: e.vendor,
      ai_categorized: e.ai_categorized,
    })
    setError(null)
    setSuggestion(null)
    categoryTouched.current = true
    setOpen(true)
  }

  const suggest = async () => {
    const text = `${form.description} ${form.vendor}`.trim()
    if (editing || categoryTouched.current || text.length < 3) return
    try {
      const s = await expenseApi.aiCategorize(text)
      if (s.confidence >= 0.5 && !categoryTouched.current) {
        setForm(f => ({ ...f, category: s.category, ai_categorized: true }))
        setSuggestion(`AI filed this under "${s.category_label}" (${Math.round(s.confidence * 100)}% sure). Change it if that's wrong.`)
      }
    } catch {
      /* suggestion is optional */
    }
  }

  const save = useMutation({
    mutationFn: () => (editing ? expenseApi.update(editing.id, form) : expenseApi.create(form)),
    onSuccess: () => {
      setOpen(false)
      refresh()
    },
    onError: err => setError(extractApiError(err, 'Could not save the expense.')),
  })

  const [confirmDelete, setConfirmDelete] = useState<Expense | null>(null)
  const remove = useMutation({
    mutationFn: (id: number) => expenseApi.remove(id),
    onSuccess: () => {
      setConfirmDelete(null)
      refresh()
    },
  })

  // ---------- AI smart entry ----------
  // Delete waits 5 seconds so it can be undone; leaving the page commits it.
  const [pending, setPending] = useState<number | null>(null)
  const pendingRef = useRef<{ id: number; timer: number } | null>(null)
  const commitDelete = () => {
    const p = pendingRef.current
    if (!p) return
    window.clearTimeout(p.timer)
    pendingRef.current = null
    remove.mutate(p.id, { onSettled: () => setPending(cur => (cur === p.id ? null : cur)) })
  }
  const commitRef = useRef(commitDelete)
  useEffect(() => { commitRef.current = commitDelete })
  useEffect(() => () => commitRef.current(), [])
  const queueDelete = (id: number) => {
    commitDelete()
    setConfirmDelete(null)
    setPending(id)
    pendingRef.current = { id, timer: window.setTimeout(() => commitRef.current(), 5000) }
  }
  const undoDelete = () => {
    window.clearTimeout(pendingRef.current?.timer)
    pendingRef.current = null
    setPending(null)
  }
  const [byAmount, setByAmount] = useState(false)

  const [text, setText] = useState('')
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [aiError, setAiError] = useState<string | null>(null)
  const keySeq = useRef(0)

  const parse = useMutation({
    mutationFn: () => expenseApi.aiParse(text),
    onSuccess: entries => {
      setAiError(null)
      setDrafts(entries.map(e => ({ ...e, key: ++keySeq.current })))
    },
    onError: err => setAiError(extractApiError(err, 'Could not read that text.')),
  })

  const patchDraft = (key: number, patch: Partial<Draft>) =>
    setDrafts(ds => ds.map(d => (d.key === key ? { ...d, ...patch } : d)))

  const saveDrafts = useMutation({
    mutationFn: async () => {
      const failed: Draft[] = []
      for (const d of drafts) {
        if (!d.amount || Number(d.amount) <= 0) {
          failed.push(d)
          continue
        }
        try {
          await expenseApi.create({
            expense_date: d.expense_date,
            category: d.category,
            amount: d.amount,
            description: d.description || d.source_text,
            vendor: d.vendor,
            ai_categorized: true,
          })
        } catch {
          failed.push(d)
        }
      }
      return failed
    },
    onSuccess: failed => {
      refresh()
      setDrafts(failed)
      if (failed.length === 0) setText('')
      setAiError(failed.length ? `${failed.length} line(s) were not saved. Fix the amount or date and try again.` : null)
    },
  })

  const readyCount = drafts.filter(d => d.amount && Number(d.amount) > 0).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">{tx("Expenses")}</h2>
          <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5">
            Everything spent on running the farm: feed, vet, wages, electricity and more
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/expenses/ai"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl glass text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-black/5"
          >
            <BrainCircuit size={16} /> {tx("AI Insights")}
          </Link>
          {canWrite && (
            <button
              onClick={openNew}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-md shadow-emerald-600/30 cursor-pointer"
            >
              <Plus size={16} /> {tx("Add Expense")}
            </button>
          )}
        </div>
      </div>

      {/* AI smart entry */}
      {canWrite && (
        <div className="glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-emerald-500" />
            <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">{tx("Smart Entry")}</h3>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Type or paste expenses the way you'd say them, one per line. The AI finds the amount, date and category for you to check.
          </p>
          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            rows={3}
            maxLength={4000}
            placeholder={'Bought 5 bags cattle feed from Sharma Traders Rs 6500 yesterday\nVet visit for Lakshmi 1200 on 12 Dec\nElectricity bill 3,200'}
            className={`${inputCls} text-xs`}
          />
          <div className="flex items-center gap-3">
            <button
              onClick={() => parse.mutate()}
              disabled={!text.trim() || parse.isPending}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              <Wand2 size={14} /> {parse.isPending ? 'Reading…' : 'Read with AI'}
            </button>
            {aiError && <span className="text-xs text-rose-600 dark:text-rose-400">{aiError}</span>}
          </div>

          {drafts.length > 0 && (
            <div className="space-y-2 pt-2">
              {drafts.map(d => (
                <div key={d.key} className="rounded-2xl border border-black/10 dark:border-white/10 p-3 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-neutral-500 italic truncate">“{d.source_text}”</p>
                    <button
                      onClick={() => setDrafts(ds => ds.filter(x => x.key !== d.key))}
                      aria-label="Remove this line"
                      className="text-neutral-400 hover:text-rose-500 cursor-pointer shrink-0"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <input type="date" value={d.expense_date} onChange={e => patchDraft(d.key, { expense_date: e.target.value, date_assumed: false })} className={inputCls} />
                    <input
                      type="number" inputMode="decimal"
                      step="0.01"
                      min="0.01"
                      placeholder="Amount ₹"
                      value={d.amount ?? ''}
                      onChange={e => patchDraft(d.key, { amount: e.target.value || null })}
                      className={`${inputCls} ${d.amount ? '' : 'ring-1 ring-rose-500/60'}`}
                    />
                    <select value={d.category} onChange={e => patchDraft(d.key, { category: e.target.value as ExpenseCategory, confidence: 1 })} className={`${inputCls} col-span-2`}>
                      {EXPENSE_CATEGORIES.map(c => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <input value={d.description} onChange={e => patchDraft(d.key, { description: e.target.value })} className={inputCls} />
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-mini">
                    <span className={d.confidence >= 0.5 ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {Math.round(d.confidence * 100)}% sure about category
                    </span>
                    {d.vendor && <span className="text-neutral-500">Vendor: {d.vendor}</span>}
                    {d.warnings.map(w => (
                      <span key={w} className="text-amber-600 dark:text-amber-400">{w}</span>
                    ))}
                  </div>
                </div>
              ))}
              <button
                onClick={() => saveDrafts.mutate()}
                disabled={readyCount === 0 || saveDrafts.isPending}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {saveDrafts.isPending ? 'Saving…' : `Save ${readyCount} expense${readyCount === 1 ? '' : 's'}`}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="glass rounded-3xl p-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div>
          <label htmlFor="expenses-date-from" className={labelCls}>{tx("From")}</label>
          <input id="expenses-date-from" type="date" value={filters.date_from ?? ''} onChange={e => setFilters(f => ({ ...f, date_from: e.target.value, date_to: f.date_to && e.target.value > f.date_to ? e.target.value : f.date_to }))} className={inputCls} />
        </div>
        <div>
          <label htmlFor="expenses-date-to" className={labelCls}>To</label>
          <input id="expenses-date-to" type="date" value={filters.date_to ?? ''} min={filters.date_from} onChange={e => setFilters(f => ({ ...f, date_to: e.target.value }))} className={inputCls} />
        </div>
        <div>
          <label htmlFor="expenses-category" className={labelCls}>{tx("Category")}</label>
          <select id="expenses-category" value={filters.category ?? ''} onChange={e => setFilters(f => ({ ...f, category: e.target.value }))} className={inputCls}>
            <option value="">{tx("All categories")}</option>
            {EXPENSE_CATEGORIES.map(c => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>{tx("Search")}</label>
          <input value={filters.search ?? ''} onChange={e => setFilters(f => ({ ...f, search: e.target.value }))} placeholder={tx("Description or vendor")} className={inputCls} />
        </div>
      </div>

      {/* Expected income vs spending, with the ML forecast */}
      <ExpectedIncomeCard canEdit={canWrite} />

      {/* Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="glass rounded-3xl p-5 space-y-1">
          <span className="text-mini font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">{tx("Total spent (selected dates)")}</span>
          <p className="text-3xl font-black text-neutral-900 dark:text-white">{inr(summary?.total, 2)}</p>
          <p className="text-xs text-neutral-500">{summary?.count ?? 0} expenses</p>
        </div>
        <div className="glass rounded-3xl p-5 lg:col-span-2 space-y-2">
          <span className="text-mini font-bold text-neutral-400 uppercase tracking-wider">{tx("Where the money went")}</span>
          {(summary?.by_category ?? []).length === 0 ? (
            <p className="text-xs text-neutral-500">No expenses in this range.</p>
          ) : (
            summary!.by_category.map(c => {
              const pct = Number(summary!.total) ? (Number(c.total) / Number(summary!.total)) * 100 : 0
              return (
                <div key={c.category} className="text-xs">
                  <div className="flex justify-between mb-0.5">
                    <span className="text-neutral-700 dark:text-neutral-300">{c.label}</span>
                    <span className="font-bold text-neutral-900 dark:text-white">{inr(c.total)} <span className="text-neutral-400 font-medium">· {pct.toFixed(0)}%</span></span>
                  </div>
                  <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      {/* Table */}
      <div className="glass rounded-3xl p-5">
        <div className="overflow-x-auto">
          <button type="button" aria-pressed={byAmount} onClick={() => setByAmount(v => !v)} className="glass-pill mb-2 px-3 py-1.5 text-xs font-semibold cursor-pointer">
            {tx(byAmount ? 'Sorted by amount' : 'Sort by amount')}
          </button>
          <table className="stack-table w-full text-left text-xs">
            <thead>
              <tr className="border-b border-black/5 dark:border-white/10 text-neutral-400 font-medium">
                <th className="pb-3">{tx("Date")}</th>
                <th className="pb-3">{tx("Category")}</th>
                <th className="pb-3">{tx("Description")}</th>
                <th className="pb-3 text-right">{tx("Amount")}</th>
                {canWrite && <th className="pb-3 text-right">{tx("Actions")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5">
              {listQuery.isLoading && (
                <tr><td colSpan={5} className="py-4"><Skeleton className="h-6 w-full rounded-lg" /></td></tr>
              )}
              {listQuery.isError && (
                <tr>
                  <td colSpan={5} className="py-4">
                    <QueryStateError
                      title={tx("Could not load expenses")}
                      message={extractApiError(listQuery.error, 'Check your connection and try again.')}
                      onRetry={() => listQuery.refetch()}
                    />
                  </td>
                </tr>
              )}
              {!listQuery.isLoading && !listQuery.isError && expenses.length === 0 && (
                <tr><td colSpan={5} className="py-8 text-center text-neutral-500">{tx("No expenses found for these filters.")}</td></tr>
              )}
              {expenses
                .filter(e => e.id !== pending)
                .sort((a, b) => (byAmount ? Number(b.amount) - Number(a.amount) : 0))
                .map(e => (
                <motion.tr layout="position" key={e.id} className="hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                  <td data-label="Date" className="py-3 font-semibold text-neutral-900 dark:text-white">{e.expense_date}</td>
                  <td data-label="Category" className="py-3">
                    <span className="px-2.5 py-0.5 rounded-full text-micro font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      {e.category_label}
                    </span>
                  </td>
                  <td data-label="Description" className="py-3 text-neutral-800 dark:text-neutral-200">
                    {e.description}
                    {e.vendor && <span className="block text-micro text-neutral-400">{e.vendor}</span>}
                    {e.ai_categorized && (
                      <span className="inline-flex items-center gap-1 text-micro text-emerald-600 dark:text-emerald-400">
                        <Sparkles size={10} /> AI-categorised
                      </span>
                    )}
                  </td>
                  <td data-label="Amount" className="py-3 text-right font-black text-rose-600 dark:text-rose-400 text-sm">{inr(e.amount, 2)}</td>
                  {canWrite && (
                    <td data-label="Actions" className="py-3 text-right">
                      <button onClick={() => openEdit(e)} aria-label={tx("Edit expense")} className="p-2 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer">
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => setConfirmDelete(e)}
                        aria-label={tx("Delete expense")}
                        className="p-2 text-neutral-500 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  )}
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={open} onClose={() => setOpen(false)} title={editing ? 'Edit Expense' : 'Add Expense'}>
        <form
          onSubmit={e => {
            e.preventDefault()
            setError(null)
            save.mutate()
          }}
          className="space-y-4 text-xs"
        >
          {error && <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">{error}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>{tx("Date")}</label>
              <input required type="date" value={form.expense_date} onChange={e => setForm(f => ({ ...f, expense_date: e.target.value }))} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>{tx("Amount (₹)")}</label>
              <input required type="number" inputMode="decimal" step="0.01" min="0.01" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className={`${inputCls} font-bold text-sm`} />
            </div>
          </div>
          <div>
            <label className={labelCls}>{tx("What was it for?")}</label>
            <input
              required
              maxLength={255}
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              onBlur={suggest}
              placeholder="e.g. Cattle feed 5 bags"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>{tx("Paid to (optional)")}</label>
            <input maxLength={150} value={form.vendor} onChange={e => setForm(f => ({ ...f, vendor: e.target.value }))} onBlur={suggest} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>{tx("Category")}</label>
            <select
              value={form.category}
              onChange={e => {
                categoryTouched.current = true
                setSuggestion(null)
                setForm(f => ({ ...f, category: e.target.value as ExpenseCategory, ai_categorized: false }))
              }}
              className={inputCls}
            >
              {EXPENSE_CATEGORIES.map(c => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
            {suggestion && (
              <p className="mt-1 text-mini text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                <Sparkles size={11} /> {suggestion}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5 cursor-pointer">{tx("Cancel")}</button>
            <button type="submit" disabled={save.isPending} className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold cursor-pointer">
              {save.isPending ? 'Saving…' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>

      {pending !== null && (
        <div role="status" className="page-in fixed bottom-24 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-4 whitespace-nowrap rounded-full bg-neutral-900 px-5 py-3 text-sm text-white shadow-xl">
          {tx("Expense deleted")}
          <button type="button" onClick={undoDelete} className="font-bold text-emerald-300 cursor-pointer">{tx("Undo")}</button>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmDelete)}
        title="Delete Expense"
        message={confirmDelete ? `Delete this ${inr(confirmDelete.amount, 2)} expense (${confirmDelete.description || confirmDelete.category_label})? This action cannot be undone.` : ''}
        confirmLabel="Delete"
        destructive
        isPending={remove.isPending}
        onConfirm={() => confirmDelete && queueDelete(confirmDelete.id)}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}

export default ExpensesPage
