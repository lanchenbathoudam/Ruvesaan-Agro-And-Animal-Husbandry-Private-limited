import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Lock, User as UserIcon, AlertCircle, Loader2, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import './login.css'

const BRAND = 'Ruvessan'

const loginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
  remember: z.boolean().optional(),
})

type LoginFormValues = z.infer<typeof loginSchema>

const GoogleIcon = () => (
  <svg width="26" height="26" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
    <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
)

const MicrosoftIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="1" y="1" width="10" height="10" fill="#F25022" />
    <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
    <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
    <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
  </svg>
)

const AppleIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="#111" aria-hidden="true">
    <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
  </svg>
)

export const LoginPage: React.FC = () => {
  const { loginWithCredentials } = useAuth()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState<string | null>(null)
<<<<<<< HEAD
=======
  const [notice, setNotice] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
>>>>>>> 4bd88cf (Update login page and assets)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
<<<<<<< HEAD
    defaultValues: { username: '', password: '' },
=======
    defaultValues: { username: 'owner', password: '', remember: false },
>>>>>>> 4bd88cf (Update login page and assets)
  })

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null)
    setNotice(null)
    try {
      await loginWithCredentials(values.username, values.password)
      navigate('/')
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Login failed. Check your credentials.')
    }
  }

<<<<<<< HEAD
=======
  const showNotice = (msg: string) => {
    setServerError(null)
    setNotice(msg)
  }

  const busy = isSubmitting

>>>>>>> 4bd88cf (Update login page and assets)
  return (
    <div className="rv-login">
      <div className="rv-shell">
        {/* ---------- Brand ---------- */}
        <section className="rv-brand">
          <img src="/ruvessan-logo.png" alt="Ruvessan logo" className="rv-logo" />
          <h1 className="rv-brand-name">{BRAND}</h1>
          <div className="rv-brand-tag">
            <span>PURE</span><i className="rv-dot" />
            <span>FRESH</span><i className="rv-dot" />
            <span>NATURAL</span>
          </div>
          <div className="rv-brand-line" />
          <p className="rv-brand-sub">Agro &amp; Animal Husbandry — Dairy Production Management</p>
        </section>

        {/* ---------- Glass login card ---------- */}
        <section className="rv-card">
          <h2>Welcome <span>Back</span></h2>
          <p className="rv-sub">Sign in to continue</p>

<<<<<<< HEAD
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 text-xs">
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">
              Username
            </label>
            <div className="relative">
              <UserIcon size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                placeholder="Enter username"
                {...register('username')}
                className="w-full pl-9 pr-3.5 py-2.5 rounded-2xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
              />
=======
          {serverError && (
            <div className="rv-alert" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{serverError}</span>
>>>>>>> 4bd88cf (Update login page and assets)
            </div>
          )}
          {notice && (
            <div className="rv-alert rv-info" role="status">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{notice}</span>
            </div>
          )}

<<<<<<< HEAD
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-emerald-500/30 transition-all hover:-translate-y-0.5 cursor-pointer flex items-center justify-center gap-2"
          >
            {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : null}
            <span>Sign In to DairyTrack</span>
            <ArrowRight size={16} />
          </button>
        </form>

        <p className="text-[10px] text-center text-neutral-400">
          Protected with JWT authentication & exact Decimal ledger accounting.
        </p>
      </div>
=======
          <form onSubmit={handleSubmit(onSubmit)} className="rv-form" noValidate>
            <div>
              <div className="rv-field">
                <span className="rv-ico"><UserIcon size={20} /></span>
                <input
                  type="text"
                  placeholder="Username"
                  autoComplete="username"
                  className="rv-input"
                  {...register('username')}
                />
              </div>
              {errors.username && <p className="rv-err">{errors.username.message}</p>}
            </div>

            <div>
              <div className="rv-field">
                <span className="rv-ico"><Lock size={20} /></span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  autoComplete="current-password"
                  className="rv-input"
                  {...register('password')}
                />
                <button
                  type="button"
                  className="rv-eye"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(v => !v)}
                >
                  {showPassword ? <Eye size={20} /> : <EyeOff size={20} />}
                </button>
              </div>
              {errors.password && <p className="rv-err">{errors.password.message}</p>}
            </div>

            <div className="rv-row">
              <label className="rv-check">
                <input type="checkbox" {...register('remember')} />
                Remember me
              </label>
              <button
                type="button"
                className="rv-link"
                onClick={() => showNotice('Password reset: please contact the farm owner/admin to reset your password.')}
              >
                Forgot Password?
              </button>
            </div>

            <button type="submit" disabled={busy} className="rv-btn">
              {isSubmitting ? <Loader2 size={18} className="rv-spin" /> : null}
              <span>Sign In</span>
              <ArrowRight size={18} />
            </button>
          </form>

          <div className="rv-or">or continue with</div>
          <div className="rv-social">
            <button type="button" aria-label="Continue with Google" onClick={() => showNotice('Google sign-in is coming soon.')}>
              <GoogleIcon />
            </button>
            <button type="button" aria-label="Continue with Microsoft" onClick={() => showNotice('Microsoft sign-in is coming soon.')}>
              <MicrosoftIcon />
            </button>
            <button type="button" aria-label="Continue with Apple" onClick={() => showNotice('Apple sign-in is coming soon.')}>
              <AppleIcon />
            </button>
          </div>

          <p className="rv-signup">
            Don&apos;t have an account?{' '}
            <button
              type="button"
              className="rv-link"
              onClick={() => showNotice('Accounts are created by the farm owner/admin.')}
            >
              Sign Up
            </button>
          </p>
        </section>
>>>>>>> 4bd88cf (Update login page and assets)
      </div>
    </div>
  )
}

export default LoginPage
