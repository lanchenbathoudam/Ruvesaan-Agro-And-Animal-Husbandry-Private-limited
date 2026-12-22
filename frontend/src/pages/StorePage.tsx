import React, { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Package, Plus, ShoppingBag, IndianRupee, Clock, PackagePlus, Pencil, Power } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFarm } from '../context/FarmContext'
import { extractApiError } from '../services/api'
import { storeApi } from '../services/businessApi'
import Modal from '../components/Modal'
import QueryStateError from '../components/QueryStateError'
import PillTabs from '../components/PillTabs'
import Skeleton from '../components/Skeleton'
import HeartButton, { useFavourites } from '../components/HeartButton'
import StickyActionBar from '../components/StickyActionBar'
import { flyToBasket } from '../utils/flyToBasket'
import { inr, todayISO } from '../utils/format'
import {
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  type PaymentMethod,
  type PaymentStatus,
  type Product,
  type ProductCategory,
  type ProductInput,
  type ProductUnit,
} from '../types/farmBusiness'

const PRESETS: { label: string; values: Partial<ProductInput> }[] = [
  { label: 'Cow for sale', values: { category: 'COW', unit: 'HEAD', track_stock: true, stock_quantity: '1' } },
  { label: 'Fresh milk', values: { name: 'Fresh milk', category: 'MILK', unit: 'LITRE', track_stock: false, stock_quantity: '0' } },
  { label: 'Cow dung', values: { name: 'Cow dung (gobar)', category: 'DUNG', unit: 'TRACTOR_LOAD', track_stock: true } },
  { label: 'Ghee', values: { name: 'Desi cow ghee', category: 'DAIRY', unit: 'KG', track_stock: true } },
  { label: 'Vermicompost', values: { name: 'Vermicompost', category: 'COMPOST', unit: 'BAG', track_stock: true } },
]

const EMPTY_PRODUCT: ProductInput = {
  name: '',
  category: 'MILK',
  unit: 'LITRE',
  unit_price: '',
  track_stock: false,
  stock_quantity: '0',
  cow: null,
  description: '',
}

const inputCls = 'w-full px-3 py-2 rounded-xl glass text-neutral-900 dark:text-white focus:outline-none'
const labelCls = 'block text-neutral-600 dark:text-neutral-300 font-semibold mb-1'

const categoryBadge: Record<ProductCategory, string> = {
  COW: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  MILK: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  DAIRY: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300',
  DUNG: 'bg-orange-500/15 text-orange-800 dark:text-orange-300',
  COMPOST: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  OTHER: 'bg-neutral-500/15 text-neutral-700 dark:text-neutral-300',
}

export const StorePage: React.FC = () => {
  const { user } = useAuth()
  const { cows } = useFarm()
  const queryClient = useQueryClient()
  const canWrite = user?.role === 'ADMIN' || user?.role === 'RECORDER'
  const actionsRef = useRef<HTMLDivElement>(null)
  const favourites = useFavourites('products')

  const [tab, setTab] = useState<'products' | 'sales'>('products')
  const [filter, setFilter] = useState<'ALL' | ProductCategory>('ALL')

  const productsQuery = useQuery({ queryKey: ['store', 'products'], queryFn: storeApi.listProducts })
  const salesQuery = useQuery({ queryKey: ['store', 'sales'], queryFn: storeApi.listSales })
  const summaryQuery = useQuery({ queryKey: ['store', 'summary'], queryFn: storeApi.salesSummary })

  const products = productsQuery.data ?? []
  const sales = salesQuery.data ?? []
  const summary = summaryQuery.data

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['store'] })
    queryClient.invalidateQueries({ queryKey: ['cows'] })
    queryClient.invalidateQueries({ queryKey: ['analytics'] })
    queryClient.invalidateQueries({ queryKey: ['expense-insights'] })
  }

  // ---- product modal ----
  const [productOpen, setProductOpen] = useState(false)
  const [editing, setEditing] = useState<Product | null>(null)
  const [pForm, setPForm] = useState<ProductInput>(EMPTY_PRODUCT)
  const [pError, setPError] = useState<string | null>(null)

  const openNewProduct = () => {
    setEditing(null)
    setPForm(EMPTY_PRODUCT)
    setPError(null)
    setProductOpen(true)
  }
  const openEditProduct = (p: Product) => {
    setEditing(p)
    setPForm({
      name: p.name,
      category: p.category,
      unit: p.unit,
      unit_price: p.unit_price,
      track_stock: p.track_stock,
      stock_quantity: p.stock_quantity,
      cow: p.cow,
      description: p.description,
    })
    setPError(null)
    setProductOpen(true)
  }

  const saveProduct = useMutation({
    mutationFn: () => {
      const payload: ProductInput = { ...pForm, cow: pForm.category === 'COW' ? pForm.cow : null }
      return editing ? storeApi.updateProduct(editing.id, payload) : storeApi.createProduct(payload)
    },
    onSuccess: () => {
      setProductOpen(false)
      refreshAll()
    },
    onError: err => setPError(extractApiError(err, 'Could not save the product.')),
  })

  const toggleActive = useMutation({
    mutationFn: (p: Product) => storeApi.updateProduct(p.id, { is_active: !p.is_active }),
    onSuccess: refreshAll,
  })

  // cows that can be listed: not sold, not already listed
  const listedCowIds = new Set(products.filter(p => p.cow && (!editing || p.id !== editing.id)).map(p => p.cow))
  const listableCows = cows.filter(c => c.status !== 'INACTIVE' && !listedCowIds.has(c.id))

  // ---- sale modal ----
  const [saleOpen, setSaleOpen] = useState(false)
  const [sProduct, setSProduct] = useState<number | ''>('')
  const [sDate, setSDate] = useState(todayISO())
  const [sQty, setSQty] = useState('1')
  const [sPrice, setSPrice] = useState('')
  const [sCustomer, setSCustomer] = useState('')
  const [sPhone, setSPhone] = useState('')
  const [sMethod, setSMethod] = useState<PaymentMethod>('CASH')
  const [sStatus, setSStatus] = useState<PaymentStatus>('PAID')
  const [sNotes, setSNotes] = useState('')
  const [sError, setSError] = useState<string | null>(null)

  const sellable = products.filter(p => p.is_active && (!p.track_stock || Number(p.stock_quantity) > 0))
  const selected = products.find(p => p.id === sProduct)

  const openSale = (p?: Product) => {
    setSProduct(p ? p.id : '')
    setSPrice(p ? p.unit_price : '')
    setSQty('1')
    setSDate(todayISO())
    setSCustomer('')
    setSPhone('')
    setSMethod('CASH')
    setSStatus('PAID')
    setSNotes('')
    setSError(null)
    setSaleOpen(true)
  }

  const saleTotal = selected ? Math.round(Number(sQty || 0) * Number(sPrice || 0) * 100) / 100 : 0

  const saveSale = useMutation({
    mutationFn: () =>
      storeApi.createSale({
        product: Number(sProduct),
        sale_date: sDate,
        quantity: sQty,
        unit_price: sPrice || undefined,
        customer_name: sCustomer,
        customer_phone: sPhone,
        payment_method: sMethod,
        payment_status: sStatus,
        notes: sNotes,
      }),
    onSuccess: () => {
      setSaleOpen(false)
      refreshAll()
    },
    onError: err => setSError(extractApiError(err, 'Could not record the sale.')),
  })

  const markPaid = useMutation({
    mutationFn: (id: number) => storeApi.updateSale(id, { payment_status: 'PAID' }),
    onSuccess: refreshAll,
  })

  // ---- restock modal ----
  const [restockFor, setRestockFor] = useState<Product | null>(null)
  const [restockQty, setRestockQty] = useState('')
  const [rError, setRError] = useState<string | null>(null)
  const restock = useMutation({
    mutationFn: () => storeApi.restock(restockFor!.id, restockQty),
    onSuccess: () => {
      setRestockFor(null)
      refreshAll()
    },
    onError: err => setRError(extractApiError(err, 'Could not update stock.')),
  })

  const visibleProducts = products.filter(p => filter === 'ALL' || p.category === filter)

  const applyPreset = (values: Partial<ProductInput>) => setPForm(f => ({ ...f, ...values }))
  const isCow = pForm.category === 'COW'

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-neutral-900 dark:text-white">Farm Store</h2>
          <p className="subtitle text-sm sm:text-base text-neutral-700 dark:text-neutral-400 mt-0.5">
            Sell cows, milk, cow dung and other farm products, and keep track of stock and money received
          </p>
        </div>
        {canWrite && (
          <div ref={actionsRef} className="flex gap-2">
            <button
              onClick={openNewProduct}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl glass text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-black/5 cursor-pointer"
            >
              <Plus size={16} /> Add Product
            </button>
            <button
              data-basket-target
              onClick={() => openSale()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-md shadow-emerald-600/30 cursor-pointer"
            >
              <ShoppingBag size={16} /> Record Sale
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass rounded-3xl p-5 space-y-1">
          <span className="text-mini font-bold text-neutral-400 uppercase tracking-wider flex items-center gap-1.5">
            <IndianRupee size={12} /> Total Sales
          </span>
          <p className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
            {inr(summary?.total_revenue, 2)}
          </p>
          <p className="text-xs text-neutral-500">{summary?.sales_count ?? 0} sales recorded</p>
        </div>
        <div className="glass rounded-3xl p-5 space-y-1">
          <span className="text-mini font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
            <Clock size={12} /> Payment Pending
          </span>
          <p className="text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400">
            {inr(summary?.pending_amount, 2)}
          </p>
          <p className="text-xs text-neutral-500">Sold but not yet paid</p>
        </div>
        <div className="glass rounded-3xl p-5 space-y-2">
          <span className="text-mini font-bold text-neutral-400 uppercase tracking-wider">Sales by product type</span>
          {(summary?.by_category ?? []).length === 0 ? (
            <p className="text-xs text-neutral-500">No sales yet</p>
          ) : (
            <ul className="space-y-1 text-xs">
              {summary!.by_category.slice(0, 4).map(c => (
                <li key={c.category} className="flex justify-between gap-2">
                  <span className="text-neutral-700 dark:text-neutral-300 truncate">{c.label}</span>
                  <span className="font-bold text-neutral-900 dark:text-white">{inr(c.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <PillTabs
        tabs={[
          { key: 'products', label: 'Products', icon: Package, count: products.length },
          { key: 'sales', label: 'Sales History', icon: ShoppingBag, count: sales.length },
        ]}
        active={tab}
        onChange={k => setTab(k as 'products' | 'sales')}
      />

      {tab === 'products' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            {[{ value: 'ALL', label: 'All' }, ...PRODUCT_CATEGORIES].map(c => (
              <button
                key={c.value}
                onClick={() => setFilter(c.value as 'ALL' | ProductCategory)}
                className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer transition-colors ${
                  filter === c.value
                    ? 'bg-emerald-700 text-white'
                    : 'glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {productsQuery.isLoading ? (
            <Skeleton className="glass rounded-3xl h-32" />
          ) : productsQuery.isError ? (
            <QueryStateError
              title="Could not load products"
              message={extractApiError(productsQuery.error, 'Check your connection and try again.')}
              onRetry={() => productsQuery.refetch()}
            />
          ) : visibleProducts.length === 0 ? (
            <div className="glass rounded-3xl p-8 text-center text-sm text-neutral-500">
              {products.length === 0
                ? 'No products yet. Add your first product, for example "Fresh milk" or "Cow dung".'
                : 'No products in this category.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {visibleProducts.map(p => {
                const stock = Number(p.stock_quantity)
                return (
                  <div key={p.id} className={`glass rounded-3xl p-5 space-y-3 ${p.is_active ? '' : 'opacity-60'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-neutral-900 dark:text-white truncate">{p.name}</h3>
                        {p.cow_code && (
                          <p className="text-mini text-neutral-500 font-mono">
                            {p.cow_code} · {p.cow_name}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className={`px-2.5 py-0.5 rounded-full text-micro font-bold ${categoryBadge[p.category]}`}>
                          {p.category_label.split(' (')[0]}
                        </span>
                        <HeartButton
                          active={favourites.has(p.id)}
                          onToggle={() => favourites.toggle(p.id)}
                          label={p.name}
                          size={17}
                        />
                      </div>
                    </div>
                    <p className="text-2xl font-black text-neutral-900 dark:text-white">
                      {inr(p.unit_price)}
                      <span className="text-xs font-semibold text-neutral-500"> {p.unit_label}</span>
                    </p>
                    <div className="text-xs text-neutral-600 dark:text-neutral-300 flex items-center justify-between">
                      <span>
                        {p.track_stock ? (
                          <>
                            Stock:{' '}
                            <b className={stock <= 0 ? 'text-rose-600' : ''}>
                              {p.stock_quantity}
                            </b>
                          </>
                        ) : (
                          'Stock not tracked'
                        )}
                      </span>
                      {!p.is_active && <span className="font-bold text-neutral-500">{p.cow ? 'Sold / hidden' : 'Hidden'}</span>}
                    </div>
                    {p.description && <p className="text-xs text-neutral-500">{p.description}</p>}
                    {canWrite && (
                      <div className="flex flex-wrap gap-2 pt-1 text-xs">
                        {p.is_active && (
                          <button
                            onClick={e => flyToBasket(e.currentTarget, () => openSale(p))}
                            disabled={p.track_stock && stock <= 0}
                            className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white font-semibold cursor-pointer"
                          >
                            Sell
                          </button>
                        )}
                        {p.track_stock && p.category !== 'COW' && (
                          <button
                            onClick={() => {
                              setRestockFor(p)
                              setRestockQty('')
                              setRError(null)
                            }}
                            className="px-3 py-1.5 rounded-xl glass inline-flex items-center gap-1 font-semibold cursor-pointer hover:bg-black/5"
                          >
                            <PackagePlus size={13} /> Restock
                          </button>
                        )}
                        <button
                          onClick={() => openEditProduct(p)}
                          className="px-3 py-1.5 rounded-xl glass inline-flex items-center gap-1 font-semibold cursor-pointer hover:bg-black/5"
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        {!(p.cow && !p.is_active) && (
                          <button
                            onClick={() => toggleActive.mutate(p)}
                            className="px-3 py-1.5 rounded-xl glass inline-flex items-center gap-1 font-semibold cursor-pointer hover:bg-black/5"
                          >
                            <Power size={13} /> {p.is_active ? 'Hide' : 'Show'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'sales' && (
        <div className="glass rounded-3xl p-5">
          <div className="overflow-x-auto">
            <table className="stack-table w-full text-left text-xs">
              <thead>
                <tr className="border-b border-black/5 dark:border-white/10 text-neutral-400 font-medium">
                  <th className="pb-3">Date</th>
                  <th className="pb-3">Product</th>
                  <th className="pb-3 col-lowpri">Customer</th>
                  <th className="pb-3 text-right">Qty</th>
                  <th className="pb-3 text-right">Rate</th>
                  <th className="pb-3 text-right">Total</th>
                  <th className="pb-3">Payment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/5">
                {sales.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-neutral-500">
                      No sales recorded yet.
                    </td>
                  </tr>
                )}
                {sales.map(s => (
                  <tr key={s.id} className="hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
                    <td data-label="Date" className="py-3 font-semibold text-neutral-900 dark:text-white">{s.sale_date}</td>
                    <td data-label="Product" className="py-3 text-neutral-800 dark:text-neutral-200">{s.product_name}</td>
                    <td data-label="Customer" className="col-lowpri py-3 text-neutral-600 dark:text-neutral-300">
                      {s.customer_name || '—'}
                      {s.customer_phone && <span className="block text-micro text-neutral-400">{s.customer_phone}</span>}
                    </td>
                    <td data-label="Qty" className="py-3 text-right">{s.quantity}</td>
                    <td data-label="Rate" className="py-3 text-right">{inr(s.unit_price, 2)}</td>
                    <td data-label="Total" className="py-3 text-right font-black text-emerald-600 dark:text-emerald-400 text-sm">
                      {inr(s.total_amount, 2)}
                    </td>
                    <td data-label="Payment" className="py-3">
                      {s.payment_status === 'PAID' ? (
                        <span className="px-2.5 py-0.5 rounded-full text-micro font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          Paid · {s.payment_method.replace('_', ' ')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-micro font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                            Pending
                          </span>
                          {canWrite && (
                            <button
                              onClick={() => markPaid.mutate(s.id)}
                              className="text-mini font-semibold text-emerald-600 dark:text-emerald-400 underline cursor-pointer"
                            >
                              Mark paid
                            </button>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Product modal */}
      <Modal isOpen={productOpen} onClose={() => setProductOpen(false)} title={editing ? 'Edit Product' : 'Add Product'}>
        <form
          onSubmit={e => {
            e.preventDefault()
            setPError(null)
            saveProduct.mutate()
          }}
          className="space-y-4 text-xs"
        >
          {pError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">{pError}</div>
          )}
          {!editing && (
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map(pr => (
                <button
                  type="button"
                  key={pr.label}
                  onClick={() => applyPreset(pr.values)}
                  className="px-2.5 py-1 rounded-full glass text-mini font-semibold hover:bg-black/5 cursor-pointer"
                >
                  {pr.label}
                </button>
              ))}
            </div>
          )}
          <div>
            <label className={labelCls}>Category</label>
            <select
              value={pForm.category}
              disabled={Boolean(editing)}
              onChange={e => {
                const category = e.target.value as ProductCategory
                setPForm(f => ({
                  ...f,
                  category,
                  cow: null,
                  ...(category === 'COW' ? { unit: 'HEAD' as ProductUnit, track_stock: true, stock_quantity: '1' } : {}),
                }))
              }}
              className={inputCls}
            >
              {PRODUCT_CATEGORIES.map(c => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          {isCow && (
            <div>
              <label className={labelCls}>Which cow?</label>
              <select
                required
                value={pForm.cow ?? ''}
                disabled={Boolean(editing)}
                onChange={e => {
                  const id = e.target.value ? Number(e.target.value) : null
                  const cow = cows.find(c => c.id === id)
                  setPForm(f => ({ ...f, cow: id, name: f.name || (cow ? `${cow.display_name} (${cow.breed})` : '') }))
                }}
                className={inputCls}
              >
                <option value="">Select a cow…</option>
                {(editing?.cow ? cows.filter(c => c.id === editing.cow) : listableCows).map(c => (
                  <option key={c.id} value={c.id}>{c.cow_code} · {c.display_name}</option>
                ))}
              </select>
              <p className="text-mini text-neutral-500 mt-1">When this cow is sold it is marked as sold in the Cows Register.</p>
            </div>
          )}
          <div>
            <label className={labelCls}>Product name</label>
            <input required value={pForm.name} onChange={e => setPForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Cow dung (gobar)" className={inputCls} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Price (₹)</label>
              <input required type="number" inputMode="decimal" step="0.01" min="0.01" value={pForm.unit_price} onChange={e => setPForm(f => ({ ...f, unit_price: e.target.value }))} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Sold</label>
              <select value={pForm.unit} disabled={isCow} onChange={e => setPForm(f => ({ ...f, unit: e.target.value as ProductUnit }))} className={inputCls}>
                {PRODUCT_UNITS.map(u => (
                  <option key={u.value} value={u.value}>{u.label}</option>
                ))}
              </select>
            </div>
          </div>
          {!isCow && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 font-semibold text-neutral-700 dark:text-neutral-200">
                <input type="checkbox" checked={pForm.track_stock} onChange={e => setPForm(f => ({ ...f, track_stock: e.target.checked }))} />
                Keep track of stock
              </label>
              {pForm.track_stock && (
                <div>
                  <label className={labelCls}>Quantity in stock</label>
                  <input type="number" inputMode="decimal" step="0.01" min="0" value={pForm.stock_quantity} onChange={e => setPForm(f => ({ ...f, stock_quantity: e.target.value }))} className={inputCls} />
                </div>
              )}
              {!pForm.track_stock && <p className="text-mini text-neutral-500">Good for fresh milk: any quantity can be sold.</p>}
            </div>
          )}
          <div>
            <label className={labelCls}>Notes (optional)</label>
            <input value={pForm.description} onChange={e => setPForm(f => ({ ...f, description: e.target.value }))} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setProductOpen(false)} className="px-4 py-2 rounded-xl glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5 cursor-pointer">Cancel</button>
            <button type="submit" disabled={saveProduct.isPending} className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold cursor-pointer">
              {saveProduct.isPending ? 'Saving…' : 'Save Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Sale modal */}
      <Modal isOpen={saleOpen} onClose={() => setSaleOpen(false)} title="Record Sale">
        <form
          onSubmit={e => {
            e.preventDefault()
            setSError(null)
            saveSale.mutate()
          }}
          className="space-y-4 text-xs"
        >
          {sError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">{sError}</div>
          )}
          <div>
            <label className={labelCls}>Product</label>
            <select
              required
              value={sProduct}
              onChange={e => {
                const id = e.target.value ? Number(e.target.value) : ''
                setSProduct(id)
                const p = products.find(x => x.id === id)
                if (p) setSPrice(p.unit_price)
                if (p?.category === 'COW') setSQty('1')
              }}
              className={inputCls}
            >
              <option value="">Select product…</option>
              {sellable.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} — {inr(p.unit_price)} {p.unit_label}
                  {p.track_stock ? ` (${p.stock_quantity} in stock)` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Date</label>
              <input required type="date" value={sDate} onChange={e => setSDate(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Quantity</label>
              <input required type="number" inputMode="decimal" step="0.01" min="0.01" disabled={selected?.category === 'COW'} value={sQty} onChange={e => setSQty(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Rate (₹)</label>
              <input required type="number" inputMode="decimal" step="0.01" min="0.01" value={sPrice} onChange={e => setSPrice(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
            <span className="font-semibold text-neutral-700 dark:text-neutral-200">Total</span>
            <span className="text-lg font-black text-emerald-700 dark:text-emerald-300">{inr(saleTotal, 2)}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Customer</label>
              <input value={sCustomer} onChange={e => setSCustomer(e.target.value)} placeholder="Name" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Phone</label>
              <input type="tel" inputMode="tel" autoComplete="off" value={sPhone} onChange={e => setSPhone(e.target.value)} className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Payment</label>
              <select value={sStatus} onChange={e => setSStatus(e.target.value as PaymentStatus)} className={inputCls}>
                <option value="PAID">Paid</option>
                <option value="PENDING">Pay later</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Method</label>
              <select value={sMethod} onChange={e => setSMethod(e.target.value as PaymentMethod)} className={inputCls}>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="CHEQUE">Cheque</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Notes (optional)</label>
            <input value={sNotes} onChange={e => setSNotes(e.target.value)} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setSaleOpen(false)} className="px-4 py-2 rounded-xl glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5 cursor-pointer">Cancel</button>
            <button type="submit" disabled={saveSale.isPending || !sProduct} className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold cursor-pointer">
              {saveSale.isPending ? 'Saving…' : 'Record Sale'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Restock modal */}
      <Modal isOpen={Boolean(restockFor)} onClose={() => setRestockFor(null)} title={`Add stock: ${restockFor?.name ?? ''}`}>
        <form
          onSubmit={e => {
            e.preventDefault()
            setRError(null)
            restock.mutate()
          }}
          className="space-y-4 text-xs"
        >
          {rError && <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300">{rError}</div>}
          <p className="text-neutral-600 dark:text-neutral-300">
            Current stock: <b>{restockFor?.stock_quantity}</b> {restockFor?.unit_label.replace('per ', '')}
          </p>
          <div>
            <label className={labelCls}>Quantity to add</label>
            <input required autoFocus type="number" inputMode="decimal" step="0.01" min="0.01" value={restockQty} onChange={e => setRestockQty(e.target.value)} className={inputCls} />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setRestockFor(null)} className="px-4 py-2 rounded-xl glass text-neutral-600 dark:text-neutral-300 hover:bg-black/5 cursor-pointer">Cancel</button>
            <button type="submit" disabled={restock.isPending} className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold cursor-pointer">
              {restock.isPending ? 'Saving…' : 'Add Stock'}
            </button>
          </div>
        </form>
      </Modal>
      {canWrite && (
        <StickyActionBar watchRef={actionsRef}>
          <button
            onClick={openNewProduct}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl glass px-4 py-2.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer"
          >
            <Plus size={16} /> Add Product
          </button>
          <button
            data-basket-target
            onClick={() => openSale()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-emerald-600/30 cursor-pointer"
          >
            <ShoppingBag size={16} /> Record Sale
          </button>
        </StickyActionBar>
      )}
    </div>
  )
}

export default StorePage
