import React, { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthShell from '../components/AuthShell'
import { cardCls, errBoxCls, fieldCls, linkCls, primaryBtnCls } from '../components/authStyles'
import { PASSWORD_RULES, passwordApi, passwordErrorMessage } from '../services/passwordApi'

export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const uid = params.get('uid') ?? ''
  const token = params.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const linkOk = Boolean(uid && token)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password !== confirm) {
      setError('The two passwords do not match.')
      return
    }
    setBusy(true)
    try {
      await passwordApi.confirmReset(uid, token, password)
      navigate('/login', { replace: true, state: { passwordReset: true } })
    } catch (err) {
      setError(passwordErrorMessage(err, 'Could not reset the password. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell>
      <section className={cardCls}>
        <h2 className="!font-sans text-[1.6rem] font-bold leading-tight">Choose a <span className="text-[#5be04a]">new password</span></h2>
        {!linkOk ? (
          <>
            <div role="alert" className={errBoxCls}>This reset link is incomplete. Open the link from your email again, or request a new one.</div>
            <p className="mt-5 text-center text-[13.5px]"><Link to="/forgot-password" className={linkCls}>Request a new link</Link></p>
          </>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            {error && (
              <div role="alert" className={errBoxCls}>
                <span>{error}</span>
              </div>
            )}
            <input type="password" required autoComplete="new-password" aria-label="New password" placeholder="New password" value={password} onChange={e => setPassword(e.target.value)} className={fieldCls} />
            <input type="password" required autoComplete="new-password" aria-label="Confirm new password" placeholder="Confirm new password" value={confirm} onChange={e => setConfirm(e.target.value)} className={fieldCls} />
            <p className="text-xs text-white/70">{PASSWORD_RULES}</p>
            <button type="submit" disabled={busy || !password || !confirm} className={primaryBtnCls}>
              {busy ? 'Saving…' : 'Set new password'}
            </button>
            {error && /invalid|expired/i.test(error) && (
              <p className="text-center text-[13.5px]"><Link to="/forgot-password" className={linkCls}>Request a new link</Link></p>
            )}
          </form>
        )}
      </section>
    </AuthShell>
  )
}

export default ResetPasswordPage
