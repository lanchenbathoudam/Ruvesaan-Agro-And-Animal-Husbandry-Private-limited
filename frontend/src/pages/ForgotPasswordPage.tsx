import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import { cardCls, errBoxCls, fieldCls, linkCls, okBoxCls, primaryBtnCls } from '../components/authStyles'
import { passwordApi, passwordErrorMessage } from '../services/passwordApi'

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      setDone(await passwordApi.requestReset(email.trim()))
    } catch (err) {
      setError(passwordErrorMessage(err, 'Could not send the reset email. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell>
      <section className={cardCls}>
        <h2 className="!font-sans text-[1.6rem] font-bold leading-tight">Forgot <span className="text-[#5be04a]">password?</span></h2>
        <p className="mt-1 text-sm text-white/90">Enter the email on your account and we will send a reset link.</p>

        {error && <div role="alert" className={errBoxCls}>{error}</div>}
        {done ? (
          <div role="status" className={okBoxCls}>
            <p>{done}</p>
            <p className="mt-2 text-white/80">No email? Check spam, or ask the farm owner/admin to reset it for you.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <input
              type="email"
              required
              autoComplete="email"
              aria-label="Email"
              placeholder="you@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className={fieldCls}
            />
            <button type="submit" disabled={busy || !email.trim()} className={primaryBtnCls}>
              {busy ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}
        <p className="mt-5 text-center text-[13.5px]"><Link to="/login" className={linkCls}>Back to sign in</Link></p>
      </section>
    </AuthShell>
  )
}

export default ForgotPasswordPage
