import { SkeletonRows } from '../components/Skeleton'
import React, { useState, useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Plus,
  Search,
  ShieldCheck,
  AlertTriangle,
  HeartPulse,
  Ban,
  History,
  Sunrise,
  Sunset,
} from 'lucide-react'
import { useFarm } from '../context/FarmContext'
import { useAuth } from '../context/AuthContext'
import { extractApiError } from '../services/api'
import { cowsApi } from '../services/dairyApi'
import { Cow, CowStatus } from '../types'
import PillTabs from '../components/PillTabs'
import Modal from '../components/Modal'
import { todayLocalISO } from '../utils/format'
import { useI18n } from '../context/I18nContext'

export const CowsPage: React.FC = () => {
  const { cows, addCow, updateCow } = useFarm()
  const { tx } = useI18n()
  const { user } = useAuth()
  const canWrite = user?.role === 'ADMIN' || user?.role === 'RECORDER'
  const location = useLocation()
  // The global search can open this page already filtered to one cow.
  const seedSearch = (location.state as { search?: string } | null)?.search
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState(seedSearch ?? '')
  const [seededKey, setSeededKey] = useState(seedSearch ? location.key : '')
  if (seedSearch && location.key !== seededKey) {
    setSeededKey(location.key)
    setSearchQuery(seedSearch)
    setSelectedStatus('ALL')
  }
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [selectedCowForEdit, setSelectedCowForEdit] = useState<Cow | null>(null)
  const [selectedCowForHistory, setSelectedCowForHistory] = useState<Cow | null>(null)
  const [historyDateFrom, setHistoryDateFrom] = useState('')
  const [historyDateTo, setHistoryDateTo] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const cowHistoryQuery = useQuery({
    queryKey: ['cows', 'history', selectedCowForHistory?.id, historyDateFrom, historyDateTo],
    queryFn: () =>
      cowsApi.history(
        selectedCowForHistory!.id,
        historyDateFrom || undefined,
        historyDateTo || undefined
      ),
    enabled: Boolean(selectedCowForHistory),
  })

  // Form states for new cow
  const [newCode, setNewCode] = useState('')
  const [newName, setNewName] = useState('')
  const [newBreed, setNewBreed] = useState('Holstein Friesian Cross')
  const [newJoinedOn, setNewJoinedOn] = useState(todayLocalISO())
  const [newStatus, setNewStatus] = useState<CowStatus>('ACTIVE')
  const [newNotes, setNewNotes] = useState('')

  // Edit status modal state
  const [editCode, setEditCode] = useState('')
  const [editName, setEditName] = useState('')
  const [editBreed, setEditBreed] = useState('')
  const [editJoinedOn, setEditJoinedOn] = useState('')
  const [editStatus, setEditStatus] = useState<CowStatus>('ACTIVE')
  const [editNotes, setEditNotes] = useState('')

  const statusCounts = useMemo(() => {
    return {
      ALL: cows.length,
      ACTIVE: cows.filter(c => c.status === 'ACTIVE').length,
      DRY: cows.filter(c => c.status === 'DRY').length,
      SICK: cows.filter(c => c.status === 'SICK').length,
      INACTIVE: cows.filter(c => c.status === 'INACTIVE').length,
    }
  }, [cows])

  const filteredCows = useMemo(() => {
    return cows.filter(c => {
      const matchStatus = selectedStatus === 'ALL' || c.status === selectedStatus
      const matchSearch =
        c.cow_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.breed.toLowerCase().includes(searchQuery.toLowerCase())
      return matchStatus && matchSearch
    })
  }, [cows, selectedStatus, searchQuery])

  const handleCreateCow = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCode.trim() || !newName.trim()) {
      setFormError(tx('Ear tag code and display name are required.'))
      return
    }
    setFormError(null)
    setIsSubmitting(true)
    try {
      await addCow({
        cow_code: newCode.trim().toUpperCase(),
        display_name: newName.trim(),
        breed: newBreed,
        joined_on: newJoinedOn,
        status: newStatus,
        notes: newNotes,
      })
      setIsAddModalOpen(false)
      setNewCode('')
      setNewName('')
      setNewNotes('')
    } catch (err) {
      setFormError(extractApiError(err, tx('Failed to register cow.')))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCowForEdit) return
    if (!editCode.trim() || !editName.trim()) {
      setFormError(tx('Ear tag code and display name are required.'))
      return
    }
    setFormError(null)
    setIsSubmitting(true)
    try {
      await updateCow(selectedCowForEdit.id, {
        cow_code: editCode.trim().toUpperCase(),
        display_name: editName.trim(),
        breed: editBreed.trim(),
        joined_on: editJoinedOn,
        status: editStatus,
        notes: editNotes,
      })
      setSelectedCowForEdit(null)
    } catch (err) {
      setFormError(extractApiError(err, tx('Failed to update cow.')))
    } finally {
      setIsSubmitting(false)
    }
  }

  const openEditModal = (cow: Cow) => {
    setFormError(null)
    setSelectedCowForEdit(cow)
    setEditCode(cow.cow_code)
    setEditName(cow.display_name)
    setEditBreed(cow.breed)
    setEditJoinedOn(cow.joined_on)
    setEditStatus(cow.status)
    setEditNotes(cow.notes || '')
  }

  const getStatusBadge = (status: CowStatus) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 text-mini font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
            <ShieldCheck size={12} /> {tx('Active Milking')}
          </span>
        )
      case 'DRY':
        return (
          <span className="inline-flex items-center gap-1 text-mini font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/20">
            <AlertTriangle size={12} /> {tx('Dry Period')}
          </span>
        )
      case 'SICK':
        return (
          <span className="inline-flex items-center gap-1 text-mini font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/20">
            <HeartPulse size={12} /> {tx('Under Treatment')}
          </span>
        )
      case 'INACTIVE':
        return (
          <span className="inline-flex items-center gap-1 text-mini font-bold px-2.5 py-0.5 rounded-full bg-neutral-500/15 text-neutral-600 dark:text-neutral-400 border border-neutral-500/20">
            <Ban size={12} /> {tx('Inactive')}
          </span>
        )
    }
  }

  return (
    <div className="space-y-6">
      {/* Header and Add Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">
            {tx('Herd Register')}
          </h2>
          <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5">
            {tx('Individual cow identities, physiological status, and lactation records')}
          </p>
        </div>
        {canWrite && (
          <button
            onClick={() => {
              setFormError(null)
              setIsAddModalOpen(true)
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-md shadow-emerald-600/30 transition-all hover:-translate-y-0.5 cursor-pointer"
          >
            <Plus size={16} />
            <span>{tx('Register New Cow')}</span>
          </button>
        )}
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <PillTabs
          tabs={[
            { key: 'ALL', label: tx('All Herd'), count: statusCounts.ALL },
            { key: 'ACTIVE', label: tx('Active'), count: statusCounts.ACTIVE },
            { key: 'DRY', label: tx('Dry'), count: statusCounts.DRY },
            { key: 'SICK', label: tx('Under Treatment'), count: statusCounts.SICK },
            { key: 'INACTIVE', label: tx('Inactive'), count: statusCounts.INACTIVE },
          ]}
          active={selectedStatus}
          onChange={setSelectedStatus}
          size="sm"
        />

        <div className="relative w-full sm:w-60 min-w-0">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            placeholder={tx('Search by tag, name or breed...')}
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl glass text-xs text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
          />
        </div>
      </div>

      {/* Cow Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredCows.map(cow => (
          <div
            key={cow.id}
            className="glass glass-interactive rounded-3xl p-5 flex flex-col justify-between gap-4 border border-white/60 dark:border-white/10"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl icon-chip icon-chip-emerald text-sm font-black shrink-0">
                    {cow.cow_code.replace('COW-', '')}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-neutral-900 dark:text-white leading-tight">
                      {cow.display_name}
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                      {cow.cow_code}
                    </p>
                  </div>
                </div>
                {getStatusBadge(cow.status)}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs py-2.5 my-2 border-y border-black/5 dark:border-white/10">
                <div>
                  <span className="text-neutral-400 block text-micro uppercase font-medium">{tx('Breed')}</span>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-200">{cow.breed}</span>
                </div>
                <div>
                  <span className="text-neutral-400 block text-micro uppercase font-medium">{tx('Lactation Day')}</span>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                    {cow.status === 'ACTIVE' ? tx('Day {day}', { day: cow.days_in_lactation || 45 }) : tx('Resting')}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-400 block text-micro uppercase font-medium">{tx('Joined Farm')}</span>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-200">{cow.joined_on}</span>
                </div>
                <div>
                  <span className="text-neutral-400 block text-micro uppercase font-medium">{tx('Last Recorded Yield')}</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {cow.last_yield ? `${cow.last_yield} L` : '—'}
                  </span>
                </div>
              </div>

              {cow.notes && (
                <p className="text-xs text-neutral-600 dark:text-neutral-400 italic line-clamp-2">
                  "{cow.notes}"
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  setHistoryDateFrom('')
                  setHistoryDateTo('')
                  setSelectedCowForHistory(cow)
                }}
                className="flex-1 py-2 px-3 text-xs font-semibold rounded-xl glass hover:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <History size={13} />
                {tx('Yield History')}
              </button>
              {canWrite && (
                <button
                  onClick={() => openEditModal(cow)}
                  className="flex-1 py-2 px-3 text-xs font-semibold rounded-xl glass hover:bg-black/5 dark:hover:bg-white/10 text-neutral-700 dark:text-neutral-200 transition-colors cursor-pointer"
                >
                  {tx('Edit Cow')}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {filteredCows.length === 0 && (
        <div className="glass rounded-3xl p-12 text-center text-neutral-400">
          <p className="text-sm">{tx('No cows found matching the filter.')}</p>
        </div>
      )}

      {/* Modal: Register New Cow */}
      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title={tx('Register Cow in Herd')}>
        <form onSubmit={handleCreateCow} className="space-y-4 text-xs">
          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">
              {tx('Permanent Ear Tag Code (Unique)')}
            </label>
            <input
              type="text"
              required
              placeholder={tx('e.g. COW-016')}
              value={newCode}
              onChange={e => setNewCode(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">
              {tx('Display / Barn Name')}
            </label>
            <input
              type="text"
              required
              placeholder={tx('e.g. Ganga II')}
              value={newName}
              onChange={e => setNewName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">{tx('Breed')}</label>
              <select
                value={newBreed}
                onChange={e => setNewBreed(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
              >
                <option value="Holstein Friesian Cross">Holstein Friesian Cross</option>
                <option value="Jersey Cross">Jersey Cross</option>
                <option value="Sahiwal">Sahiwal</option>
                <option value="Gir">Gir</option>
                <option value="Red Sindhi">Red Sindhi</option>
                <option value="Other">{tx('Other')}</option>
              </select>
            </div>
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">{tx('Status')}</label>
              <select
                value={newStatus}
                onChange={e => setNewStatus(e.target.value as CowStatus)}
                className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
              >
                <option value="ACTIVE">{tx('Active Milking')}</option>
                <option value="DRY">{tx('Dry (Pre-calving)')}</option>
                <option value="SICK">{tx('Sick (Quarantine)')}</option>
                <option value="INACTIVE">{tx('Inactive')}</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">{tx('Joined Farm Date')}</label>
            <input
              type="date"
              value={newJoinedOn}
              onChange={e => setNewJoinedOn(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">{tx('Notes / Behavioral Traits')}</label>
            <textarea
              rows={2}
              placeholder={tx('e.g. Docile, healthy eater...')}
              value={newNotes}
              onChange={e => setNewNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="px-4 py-2 rounded-xl glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5"
            >
              {tx('Cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold shadow-md shadow-emerald-600/30 cursor-pointer"
            >
              {isSubmitting ? tx('Saving...') : tx('Save Cow')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Update Cow Status */}
      <Modal
        isOpen={!!selectedCowForEdit}
        onClose={() => setSelectedCowForEdit(null)}
        title={tx('Edit {name} ({code})', { name: selectedCowForEdit?.display_name ?? '', code: selectedCowForEdit?.cow_code ?? '' })}
      >
        <form onSubmit={handleUpdateStatus} className="space-y-4 text-xs">
          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">{tx('Ear Tag Code')}</label>
              <input
                type="text"
                required
                value={editCode}
                onChange={e => setEditCode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">{tx('Display / Barn Name')}</label>
              <input
                type="text"
                required
                value={editName}
                onChange={e => setEditName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">{tx('Breed')}</label>
              <input
                type="text"
                list="breed-options"
                value={editBreed}
                onChange={e => setEditBreed(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <datalist id="breed-options">
                <option value="Holstein Friesian Cross" />
                <option value="Jersey Cross" />
                <option value="Jersey" />
                <option value="Sahiwal" />
                <option value="Gir" />
                <option value="Gir Cross" />
                <option value="Red Sindhi" />
              </datalist>
            </div>
            <div>
              <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">{tx('Joined Farm Date')}</label>
              <input
                type="date"
                value={editJoinedOn}
                onChange={e => setEditJoinedOn(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">{tx('Operational Status')}</label>
            <select
              value={editStatus}
              onChange={e => setEditStatus(e.target.value as CowStatus)}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            >
              <option value="ACTIVE">{tx('Active Milking (Include in daily milking)')}</option>
              <option value="DRY">{tx('Dry Period (Exclude from daily milking)')}</option>
              <option value="SICK">{tx('Sick / Quarantine (Discard milk)')}</option>
              <option value="INACTIVE">{tx('Inactive / Sold')}</option>
            </select>
          </div>
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">{tx('Veterinary / Status Notes')}</label>
            <textarea
              rows={3}
              value={editNotes}
              onChange={e => setEditNotes(e.target.value)}
              placeholder={tx('Reason for status change, medication given, expected dry period end date...')}
              className="w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setSelectedCowForEdit(null)}
              className="px-4 py-2 rounded-xl glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5"
            >
              {tx('Cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold shadow-md shadow-emerald-600/30 cursor-pointer"
            >
              {isSubmitting ? tx('Saving...') : tx('Save Changes')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Cow Profile & Production History */}
      <Modal
        isOpen={!!selectedCowForHistory}
        onClose={() => setSelectedCowForHistory(null)}
        title={tx('Yield History — {name} ({code})', { name: selectedCowForHistory?.display_name ?? '', code: selectedCowForHistory?.cow_code ?? '' })}
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-black/5 dark:bg-white/5">
            <div>
              <span className="text-micro text-neutral-400 uppercase block">{tx('Breed')}</span>
              <span className="font-semibold text-neutral-900 dark:text-white">{selectedCowForHistory?.breed}</span>
            </div>
            <div>
              <span className="text-micro text-neutral-400 uppercase block">{tx('Weekly Avg')}</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {(selectedCowForHistory?.weekly_avg_litres || 0).toFixed(2)} L
              </span>
            </div>
            <div>
              <span className="text-micro text-neutral-400 uppercase block">{tx('Records Shown')}</span>
              <span className="font-bold text-neutral-900 dark:text-white">
                {cowHistoryQuery.data?.length ?? 0}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-micro font-bold text-neutral-400 uppercase mb-1">{tx('From Date')}</label>
              <input
                type="date"
                value={historyDateFrom}
                onChange={e => setHistoryDateFrom(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-micro font-bold text-neutral-400 uppercase mb-1">{tx('To Date')}</label>
              <input
                type="date"
                value={historyDateTo}
                onChange={e => setHistoryDateTo(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-black/5 dark:divide-white/5 rounded-2xl glass p-2">
            {cowHistoryQuery.isLoading ? (
              <SkeletonRows label={tx('Loading cow yield history...')} />
            ) : (cowHistoryQuery.data ?? []).length === 0 ? (
              <p className="p-4 text-center text-neutral-400">{tx('No yield entries recorded in this date range.')}</p>
            ) : (
              (cowHistoryQuery.data ?? []).map(item => (
                <div key={item.id} className="flex items-center justify-between py-2 px-2">
                  <div className="flex items-center gap-2">
                    {item.session === 'MORNING' ? (
                      <Sunrise size={13} className="text-amber-500" />
                    ) : (
                      <Sunset size={13} className="text-sky-500" />
                    )}
                    <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                      {item.production_date}
                    </span>
                    <span className="text-micro uppercase text-neutral-400">{item.session === 'MORNING' ? tx('Morning') : tx('Evening')}</span>
                  </div>
                  <span
                    className={`font-bold ${
                      item.quantity_litres === 0
                        ? 'text-neutral-500'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {item.quantity_litres.toFixed(2)} L
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default CowsPage
