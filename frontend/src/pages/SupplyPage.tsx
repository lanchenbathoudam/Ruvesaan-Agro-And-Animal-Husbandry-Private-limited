import React, { useState } from 'react'
import {
  Truck,
  Plus,
  Scale,
  Receipt,
  Building,
  Phone,
  Mail,
  MapPin,
  CheckCircle2,
  Pencil,
} from 'lucide-react'
import { useFarm } from '../context/FarmContext'
import { useAuth } from '../context/AuthContext'
import { extractApiError } from '../services/api'
import Modal from '../components/Modal'
import BuyerPortalLink from '../components/BuyerPortalLink'
import { SupplyRecord } from '../types'
import { todayLocalISO } from '../utils/format'

export const SupplyPage: React.FC = () => {
  const { supply, buyer, rate, records, recordSupply, updateBuyer, saveRate, updateSupply } = useFarm()
  const { user } = useAuth()
  const canWrite = user?.role === 'ADMIN' || user?.role === 'RECORDER'
  const isAdmin = user?.role === 'ADMIN'
  const [isSupplyModalOpen, setIsSupplyModalOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [date, setDate] = useState(todayLocalISO())
  const [session, setSession] = useState<'FULL_DAY' | 'MORNING' | 'EVENING'>('FULL_DAY')
  const [litres, setLitres] = useState('')
  const [notes, setNotes] = useState('')

  // Edit state: buyer details, contract rate, dispatch rows
  const [isBuyerModalOpen, setIsBuyerModalOpen] = useState(false)
  const [buyerForm, setBuyerForm] = useState({ name: '', contact_person: '', phone: '', email: '', address: '' })
  const [isRateModalOpen, setIsRateModalOpen] = useState(false)
  const [rateForm, setRateForm] = useState({ rate_per_litre: '', effective_from: '', notes: '' })
  const [editingSupply, setEditingSupply] = useState<SupplyRecord | null>(null)
  const [supplyForm, setSupplyForm] = useState<{
    supply_date: string
    session: SupplyRecord['session']
    quantity: string
    notes: string
  }>({ supply_date: '', session: 'FULL_DAY', quantity: '', notes: '' })

  // Calculate produced vs supplied on latest date
  const latestDate = supply.length > 0 ? supply[0].supply_date : todayLocalISO()
  const producedOnLatestDate = records
    .filter(r => r.production_date === latestDate)
    .reduce((sum, r) => sum + r.quantity_litres, 0)
  const suppliedOnLatestDate = supply
    .filter(s => s.supply_date === latestDate)
    .reduce((sum, s) => sum + s.quantity_litres, 0)
  const farmRetentionLitres = Math.max(0, producedOnLatestDate - suppliedOnLatestDate)

  const totalSuppliedAllTime = supply.reduce((sum, s) => sum + s.quantity_litres, 0)
  const totalAmountAllTime = supply.reduce((sum, s) => sum + s.total_amount, 0)

  const handleSubmitSupply = async (e: React.FormEvent) => {
    e.preventDefault()
    const vol = parseFloat(litres)
    if (isNaN(vol) || vol <= 0) {
      setFormError('Quantity must be greater than zero.')
      return
    }
    setFormError(null)
    setIsSubmitting(true)
    try {
      await recordSupply(date, session, vol, notes)
      setIsSupplyModalOpen(false)
      setLitres('')
      setNotes('')
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to record supply dispatch.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const openBuyerEdit = () => {
    setFormError(null)
    setBuyerForm({
      name: buyer.name,
      contact_person: buyer.contact_person,
      phone: buyer.phone,
      email: buyer.email,
      address: buyer.address,
    })
    setIsBuyerModalOpen(true)
  }

  const handleSaveBuyer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!buyerForm.name.trim()) {
      setFormError('Buyer name is required.')
      return
    }
    setFormError(null)
    setIsSubmitting(true)
    try {
      await updateBuyer(buyer.id, {
        name: buyerForm.name.trim(),
        contact_person: buyerForm.contact_person.trim(),
        phone: buyerForm.phone.trim(),
        email: buyerForm.email.trim(),
        address: buyerForm.address.trim(),
      })
      setIsBuyerModalOpen(false)
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to update buyer.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const openRateEdit = () => {
    setFormError(null)
    setRateForm({
      rate_per_litre: rate.rate_per_litre ? String(rate.rate_per_litre) : '',
      effective_from: rate.effective_from || todayLocalISO(),
      notes: rate.notes || '',
    })
    setIsRateModalOpen(true)
  }

  const handleSaveRate = async (e: React.FormEvent) => {
    e.preventDefault()
    const value = parseFloat(rateForm.rate_per_litre)
    if (isNaN(value) || value <= 0) {
      setFormError('Rate per litre must be greater than zero.')
      return
    }
    setFormError(null)
    setIsSubmitting(true)
    try {
      await saveRate({
        rate_per_litre: value.toFixed(2),
        effective_from: rateForm.effective_from,
        notes: rateForm.notes.trim(),
      })
      setIsRateModalOpen(false)
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to update contract rate.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const openSupplyEdit = (s: SupplyRecord) => {
    setFormError(null)
    setEditingSupply(s)
    setSupplyForm({
      supply_date: s.supply_date,
      session: s.session,
      quantity: String(s.quantity_litres),
      notes: s.notes || '',
    })
  }

  const handleSaveSupply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingSupply) return
    const vol = parseFloat(supplyForm.quantity)
    if (isNaN(vol) || vol <= 0) {
      setFormError('Quantity must be greater than zero.')
      return
    }
    setFormError(null)
    setIsSubmitting(true)
    try {
      await updateSupply(editingSupply.id, {
        supply_date: supplyForm.supply_date,
        session: supplyForm.session,
        quantity_litres: vol.toFixed(2),
        notes: supplyForm.notes,
      })
      setEditingSupply(null)
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to update dispatch.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
            Wholesale Milk Supply & Buyer Dispatch
          </h2>
          <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5">
            Reconcile daily milk produced on farm against volume handed over to wholesale buyer
          </p>
        </div>
        {canWrite && (
          <button
            onClick={() => {
              setFormError(null)
              setIsSupplyModalOpen(true)
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-md shadow-emerald-600/30 transition-all hover:-translate-y-0.5 cursor-pointer"
          >
            <Plus size={16} />
            <span>Log Daily Supply Dispatch</span>
          </button>
        )}
      </div>

      {/* 3-Card Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Buyer Profile Card */}
        <div className="glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
              <Building size={14} className="text-emerald-500" />
              <span>Designated Wholesale Buyer</span>
            </div>
            {canWrite && (
              <button type="button" onClick={openBuyerEdit} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass text-mini font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer">
                <Pencil size={12} /> Edit
              </button>
            )}
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-900 dark:text-white">{buyer.name}</h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{buyer.contact_person}</p>
          </div>
          <div className="space-y-1 text-xs text-neutral-600 dark:text-neutral-300 pt-2 border-t border-black/5 dark:border-white/10">
            <div className="flex items-center gap-2">
              <Phone size={13} className="text-neutral-400" />
              <span>{buyer.phone}</span>
            </div>
            {buyer.email && (
              <div className="flex items-center gap-2">
                <Mail size={13} className="text-neutral-400" />
                <span className="truncate">{buyer.email}</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <MapPin size={13} className="text-neutral-400" />
              <span className="truncate">{buyer.address}</span>
            </div>
          </div>
          {isAdmin && <BuyerPortalLink buyer={buyer} />}
        </div>

        {/* Pricing Agreement Card */}
        <div className="glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
              <Receipt size={14} className="text-amber-500" />
              <span>Active Contract Pricing</span>
            </div>
            {isAdmin && (
              <button type="button" onClick={openRateEdit} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass text-mini font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer">
                <Pencil size={12} /> Edit
              </button>
            )}
          </div>
          <div>
            <span className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400">
              ₹{rate.rate_per_litre.toFixed(2)}
            </span>
            <span className="text-xs font-semibold text-neutral-400 ml-1.5">per Litre</span>
          </div>
          {rate.is_configured === false ? (
            <p role="alert" className="text-xs font-semibold text-amber-700 dark:text-amber-300">
              No contract rate is set, so supply cannot be logged.{' '}
              {isAdmin ? 'Use Edit to add the rate.' : 'Ask a Farm Administrator to add it.'}
            </p>
          ) : (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Effective from: {rate.effective_from} · {rate.notes}
            </p>
          )}
        </div>

        {/* Reconciliation Ratio Card */}
        <div className="glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
            <Scale size={14} className="text-blue-500" />
            <span>Latest Day Reconciliation ({latestDate})</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs pt-1">
            <div className="p-2 rounded-xl bg-black/5 dark:bg-white/5">
              <span className="text-neutral-400 block text-micro uppercase">Produced</span>
              <span className="font-bold text-neutral-900 dark:text-white">{producedOnLatestDate.toFixed(1)} L</span>
            </div>
            <div className="p-2 rounded-xl bg-black/5 dark:bg-white/5">
              <span className="text-neutral-400 block text-micro uppercase">Supplied</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">{suppliedOnLatestDate.toFixed(1)} L</span>
            </div>
          </div>
          <p className="text-mini text-neutral-500 dark:text-neutral-400">
            Farm retention: <span className="font-semibold text-neutral-800 dark:text-neutral-200">{farmRetentionLitres.toFixed(1)} L</span> (home consumption / calf feeding)
          </p>
        </div>
      </div>

      {/* Supply History Table */}
      <div className="glass rounded-3xl p-5">
        <h3 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider mb-4">
          Wholesale Supply Dispatch Ledger
        </h3>

        <div className="overflow-x-auto">
          <table className="stack-table w-full text-left text-xs">
            <thead>
              <tr className="border-b border-black/5 dark:border-white/10 text-neutral-400 font-medium pb-3">
                <th className="pb-3">Supply Date</th>
                <th className="pb-3">Buyer</th>
                <th className="pb-3">Session</th>
                <th className="pb-3 text-right">Volume (Litres)</th>
                <th className="pb-3 text-right">Applied Rate</th>
                <th className="pb-3 text-right">Total Billing Value</th>
                <th className="pb-3 md:pl-6 col-lowpri">Dispatch Notes</th>
                {canWrite && <th className="pb-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5 dark:divide-white/5">
              {supply.map(s => (
                <tr key={s.id} className="hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                  <td data-label="Supply Date" className="py-3 font-semibold text-neutral-900 dark:text-white">{s.supply_date}</td>
                  <td data-label="Buyer" className="py-3 font-medium text-neutral-800 dark:text-neutral-200">{s.buyer_name}</td>
                  <td data-label="Session" className="py-3">
                    <span className="px-2 py-0.5 rounded-full text-micro font-bold bg-neutral-500/10 text-neutral-600 dark:text-neutral-300">
                      {s.session}
                    </span>
                  </td>
                  <td data-label="Volume (Litres)" className="py-3 text-right font-black text-neutral-900 dark:text-white">
                    {s.quantity_litres.toFixed(2)} L
                  </td>
                  <td data-label="Applied Rate" className="py-3 text-right font-semibold text-neutral-600 dark:text-neutral-400">
                    ₹{s.rate_per_litre_applied.toFixed(2)}
                  </td>
                  <td data-label="Total Billing Value" className="py-3 text-right font-black text-emerald-600 dark:text-emerald-400">
                    ₹{s.total_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td data-label="Dispatch Notes" className="col-lowpri py-3 md:pl-6 text-neutral-500 dark:text-neutral-400 italic">
                    {s.notes || '—'}
                  </td>
                  {canWrite && (
                    <td data-label="Action" className="py-3 text-right">
                      <button type="button" onClick={() => openSupplyEdit(s)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg glass text-mini font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer">
                        <Pencil size={12} /> Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Record Supply */}
      <Modal isOpen={isSupplyModalOpen} onClose={() => setIsSupplyModalOpen(false)} title="Log Wholesale Supply Dispatch">
        <form onSubmit={handleSubmitSupply} className="space-y-4 text-xs">
          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Dispatch Date</label>
            <input
              type="date"
              required
              value={date}
              onChange={e => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Session</label>
            <select
              value={session}
              onChange={e => setSession(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            >
              <option value="FULL_DAY">Full Day Combined</option>
              <option value="MORNING">Morning Tanker</option>
              <option value="EVENING">Evening Tanker</option>
            </select>
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Quantity Handed Over (Litres)</label>
            <input
              type="number" inputMode="decimal"
              step="0.1"
              required
              placeholder="e.g. 145.5"
              value={litres}
              onChange={e => setLitres(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white font-bold text-sm focus:outline-none"
            />
            {litres && (
              <p className="text-mini text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                Estimated Value: ₹{(parseFloat(litres) * rate.rate_per_litre).toFixed(2)} (at ₹{rate.rate_per_litre}/L)
              </p>
            )}
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Dispatch / Tanker Notes</label>
            <input
              type="text"
              placeholder="e.g. Tanker #04, driver signature on receipt #881"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsSupplyModalOpen(false)}
              className="px-4 py-2 rounded-xl glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold shadow-md shadow-emerald-600/30 cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : 'Confirm Dispatch'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit Buyer */}
      <Modal isOpen={isBuyerModalOpen} onClose={() => setIsBuyerModalOpen(false)} title="Edit Wholesale Buyer">
        <form onSubmit={handleSaveBuyer} className="space-y-4 text-xs">
          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Buyer / Cooperative Name</label>
            <input type="text" required value={buyerForm.name} onChange={e => setBuyerForm(p => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Contact Person</label>
              <input type="text" value={buyerForm.contact_person} onChange={e => setBuyerForm(p => ({ ...p, contact_person: e.target.value }))} className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Phone</label>
              <input type="tel" inputMode="tel" autoComplete="off" value={buyerForm.phone} onChange={e => setBuyerForm(p => ({ ...p, phone: e.target.value }))} className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Email</label>
            <input type="email" inputMode="email" autoComplete="off" value={buyerForm.email} onChange={e => setBuyerForm(p => ({ ...p, email: e.target.value }))} className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Address</label>
            <textarea rows={2} value={buyerForm.address} onChange={e => setBuyerForm(p => ({ ...p, address: e.target.value }))} className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsBuyerModalOpen(false)}
              className="px-4 py-2 rounded-xl glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold shadow-md shadow-emerald-600/30 cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : 'Save Buyer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit Contract Rate */}
      <Modal isOpen={isRateModalOpen} onClose={() => setIsRateModalOpen(false)} title="Edit Contract Pricing">
        <form onSubmit={handleSaveRate} className="space-y-4 text-xs">
          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Rate per Litre (₹)</label>
              <input type="number" inputMode="decimal" step="0.01" min="0.01" required value={rateForm.rate_per_litre} onChange={e => setRateForm(p => ({ ...p, rate_per_litre: e.target.value }))} className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Effective From</label>
              <input type="date" required value={rateForm.effective_from} onChange={e => setRateForm(p => ({ ...p, effective_from: e.target.value }))} className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Contract Notes</label>
            <input type="text" value={rateForm.notes} onChange={e => setRateForm(p => ({ ...p, notes: e.target.value }))} className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <p className="text-mini text-neutral-500 dark:text-neutral-400">
            Dispatches already logged keep the rate they were billed at. New dispatches use this rate.
          </p>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsRateModalOpen(false)}
              className="px-4 py-2 rounded-xl glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold shadow-md shadow-emerald-600/30 cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : 'Save Rate'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit Dispatch */}
      <Modal
        isOpen={!!editingSupply}
        onClose={() => setEditingSupply(null)}
        title={`Edit Dispatch — ${editingSupply?.supply_date ?? ''}`}
      >
        <form onSubmit={handleSaveSupply} className="space-y-4 text-xs">
          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Dispatch Date</label>
              <input type="date" required value={supplyForm.supply_date} onChange={e => setSupplyForm(p => ({ ...p, supply_date: e.target.value }))} className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            </div>
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Session</label>
              <select
                value={supplyForm.session}
                onChange={e => setSupplyForm(p => ({ ...p, session: e.target.value as SupplyRecord['session'] }))}
                className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="FULL_DAY">Full Day Combined</option>
                <option value="MORNING">Morning Tanker</option>
                <option value="EVENING">Evening Tanker</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Quantity Handed Over (Litres)</label>
            <input type="number" inputMode="decimal" step="0.01" min="0.01" required value={supplyForm.quantity} onChange={e => setSupplyForm(p => ({ ...p, quantity: e.target.value }))} className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            {editingSupply && supplyForm.quantity && (
              <p className="text-mini text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                New billing value: ₹{(parseFloat(supplyForm.quantity || '0') * editingSupply.rate_per_litre_applied).toFixed(2)} (at the ₹{editingSupply.rate_per_litre_applied.toFixed(2)}/L this dispatch was billed at)
              </p>
            )}
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">Dispatch / Tanker Notes</label>
            <input type="text" value={supplyForm.notes} onChange={e => setSupplyForm(p => ({ ...p, notes: e.target.value }))} className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setEditingSupply(null)}
              className="px-4 py-2 rounded-xl glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold shadow-md shadow-emerald-600/30 cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

export default SupplyPage
