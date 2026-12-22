import React from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { useAuth } from '../context/AuthContext'
import { portalApi } from '../services/portalApi'
import { inr } from '../utils/format'
import './login.css'
import './register.css'

const litres = (v: string) => `${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`
const day = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

/** Read-only home for Buyer accounts: their own supplies, payments and balance. */
export const PortalPage: React.FC = () => {
  const { user, isLoading, logout } = useAuth()
  const navigate = useNavigate()
  const allowed = user?.role === 'BUYER'

  const me = useQuery({ queryKey: ['portal', 'me'], queryFn: portalApi.me, enabled: allowed, retry: false })
  const supplies = useQuery({ queryKey: ['portal', 'supplies'], queryFn: portalApi.supplies, enabled: allowed && me.isSuccess })
  const payments = useQuery({ queryKey: ['portal', 'payments'], queryFn: portalApi.payments, enabled: allowed && me.isSuccess })

  if (isLoading) {
    return (
      <div className="rv-login">
        <div className="rv-shell" style={{ gridTemplateColumns: '1fr' }}>
          <p className="rv-sub" role="status">Loading your account...</p>
        </div>
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (!allowed) return <Navigate to={user.is_self_registered ? '/welcome' : '/dashboard'} replace />

  const signOut = async () => {
    navigate('/', { replace: true })
    await logout()
  }
  const notLinked = isAxiosError(me.error) && me.error.response?.status === 404
  const name = `${user.first_name} ${user.last_name}`.trim() || user.username

  return (
    <div className="rv-login">
      <div className="rv-shell" style={{ gridTemplateColumns: '1fr' }}>
        <section className="rv-card rv-wide">
          <h2>Hello, <span>{name}</span></h2>
          <p className="rv-sub">Buyer portal{me.data ? ` · ${me.data.buyer.name}` : ''}</p>

          {me.isLoading && <p className="rv-shop-note" role="status">Loading your account...</p>}

          {notLinked && (
            <p className="rv-shop-note" role="status">
              Your account is not linked to a buyer yet. Please contact Ruvessan and ask them to link it.
              {user.is_self_registered && <> Meanwhile you can <Link to="/welcome" className="rv-link">browse the Farm Store</Link>.</>}
            </p>
          )}
          {me.isError && !notLinked && (
            <p className="rv-shop-note" role="alert">
              Could not load your account.{' '}
              <button type="button" className="rv-link" onClick={() => me.refetch()}>Try again</button>
            </p>
          )}

          {me.data && (
            <>
              <dl className="rv-products" aria-label="Balance summary">
                <div className="rv-product"><span className="rv-product-cat">Billed</span><b>{inr(me.data.summary.total_billed, 2)}</b><small>{litres(me.data.summary.total_supplied_litres)} supplied</small></div>
                <div className="rv-product"><span className="rv-product-cat">Paid</span><b>{inr(me.data.summary.total_paid, 2)}</b></div>
                <div className="rv-product"><span className="rv-product-cat">Balance due</span><b>{inr(me.data.summary.outstanding_balance, 2)}</b>
                  {Number(me.data.summary.outstanding_balance) < 0 && <small>Negative means you have paid in advance.</small>}
                </div>
              </dl>

              <h3 style={{ marginTop: '1.4rem' }}>Supplies</h3>
              {supplies.isLoading && <p className="rv-shop-note" role="status">Loading supplies...</p>}
              {supplies.isError && <p className="rv-shop-note" role="alert">Could not load supplies. <button type="button" className="rv-link" onClick={() => supplies.refetch()}>Try again</button></p>}
              {supplies.data && supplies.data.length === 0 && <p className="rv-shop-note">No supplies recorded yet.</p>}
              {supplies.data && supplies.data.length > 0 && (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead><tr style={{ textAlign: 'left' }}><th scope="col">Date</th><th scope="col">Session</th><th scope="col">Litres</th><th scope="col">Rate / L</th><th scope="col">Amount</th></tr></thead>
                    <tbody>
                      {supplies.data.map(s => (
                        <tr key={s.id}><td>{day(s.supply_date)}</td><td>{s.session_label}</td><td>{litres(s.quantity_litres)}</td><td>{inr(s.rate_per_litre_applied, 2)}</td><td>{inr(s.total_amount, 2)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <h3 style={{ marginTop: '1.4rem' }}>Payments</h3>
              {payments.isLoading && <p className="rv-shop-note" role="status">Loading payments...</p>}
              {payments.isError && <p className="rv-shop-note" role="alert">Could not load payments. <button type="button" className="rv-link" onClick={() => payments.refetch()}>Try again</button></p>}
              {payments.data && payments.data.length === 0 && <p className="rv-shop-note">No payments recorded yet.</p>}
              {payments.data && payments.data.length > 0 && (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                    <thead><tr style={{ textAlign: 'left' }}><th scope="col">Date</th><th scope="col">Method</th><th scope="col">Reference</th><th scope="col">Amount</th></tr></thead>
                    <tbody>
                      {payments.data.map(p => (
                        <tr key={p.id}><td>{day(p.payment_date)}</td><td>{p.method_label}</td><td>{p.reference_no || '-'}</td><td>{inr(p.amount, 2)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          <p className="rv-signup">
            <Link to="/terms" className="rv-link">Terms &amp; Conditions</Link>
            {' · '}
            <Link to="/privacy" className="rv-link">Privacy Policy</Link>
          </p>
          <button type="button" className="rv-btn" style={{ width: '100%', marginTop: '1.2rem' }} onClick={signOut}>
            <span>Sign Out</span>
          </button>
        </section>
      </div>
    </div>
  )
}

export default PortalPage
