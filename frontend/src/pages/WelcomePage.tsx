import { SkeletonRows } from '../components/Skeleton'
import React, { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../context/AuthContext'
import { catalogueApi } from '../services/dairyApi'
import './login.css'
import './register.css'

const ROLE_LABEL: Record<string, string> = {
  BUYER: 'Buyer',
  VIEWER: 'Viewer',
}

/** Home for public (self-registered) Buyer and Viewer accounts: browse the Farm Store, read-only. */
export const WelcomePage: React.FC = () => {
  const { user, isLoading, logout } = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('ALL')

  const allowed = Boolean(user?.is_self_registered)
  const { data: items = [], isLoading: loadingItems, isError } = useQuery({
    queryKey: ['catalogue'],
    queryFn: catalogueApi.list,
    enabled: allowed,
  })

  const categories = useMemo(() => {
    const seen = new Map<string, string>()
    items.forEach(i => seen.set(i.category, i.category_label))
    return Array.from(seen, ([value, label]) => ({ value, label }))
  }, [items])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter(
      i =>
        (category === 'ALL' || i.category === category) &&
        (!q || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)),
    )
  }, [items, search, category])

  if (isLoading) {
    return (
      <div className="rv-login">
        <div className="rv-shell" style={{ gridTemplateColumns: '1fr' }}>
          <SkeletonRows label="Loading your account" />
        </div>
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (!user.is_self_registered) return <Navigate to="/dashboard" replace />

  const name = `${user.first_name} ${user.last_name}`.trim() || user.username

  const signOut = async () => {
    navigate('/', { replace: true })
    await logout()
  }

  return (
    <div className="rv-login">
      <div className="rv-shell" style={{ gridTemplateColumns: '1fr' }}>
        <section className="rv-card rv-wide">
          <h2>Welcome, <span>{name}</span></h2>
          <p className="rv-sub">{ROLE_LABEL[user.role] ?? 'Public'} account · Farm Store</p>
          {user.role === 'BUYER' && (
            <p className="rv-shop-note">
              <Link to="/portal" className="rv-link">Open my buyer portal</Link> to see your supplies, payments and balance.
            </p>
          )}

          <div className="rv-shop-tools">
            <input
              type="search"
              className="rv-input rv-plain"
              placeholder="Search products"
              aria-label="Search products"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          {categories.length > 1 && (
            <div className="rv-chips" role="group" aria-label="Filter by category">
              <button type="button" className={`rv-chip${category === 'ALL' ? ' on' : ''}`} onClick={() => setCategory('ALL')}>
                All
              </button>
              {categories.map(c => (
                <button
                  key={c.value}
                  type="button"
                  className={`rv-chip${category === c.value ? ' on' : ''}`}
                  onClick={() => setCategory(c.value)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {loadingItems && <SkeletonRows label="Loading products" />}
          {isError && <p className="rv-shop-note" role="alert">Could not load products. Please try again later.</p>}
          {!loadingItems && !isError && visible.length === 0 && (
            <p className="rv-shop-note">{items.length === 0 ? 'No products are listed right now.' : 'No products match your search.'}</p>
          )}

          <ul className="rv-products">
            {visible.map(item => (
              <li key={item.id} className="rv-product">
                <span className="rv-product-cat">{item.category_label}</span>
                <b>{item.name}</b>
                {item.description && <p>{item.description}</p>}
                <small>Sold {item.unit_label}</small>
              </li>
            ))}
          </ul>

          <p className="rv-shop-note">To place an order or ask about prices, please contact Ruvessan directly.</p>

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

export default WelcomePage
