import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm, type UseFormSetError } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import axios from 'axios'
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, User as UserIcon } from 'lucide-react'
import { authApi } from '../services/dairyApi'
import { extractApiError } from '../services/api'
import { rememberTermsAccepted } from '../legal/legalContent'
import './login.css'
import './register.css'
import './register-black.css'

const BRAND = 'Ruvessan'

const registerSchema = z
  .object({
    first_name: z.string().trim().min(1, 'First name is required').max(150),
    last_name: z.string().trim().max(150).optional(),
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters')
      .max(150)
      .regex(/^[\w.@+-]+$/, 'Use letters, digits and @ . + - _ only'),
    email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
    role: z.enum(['VIEWER', 'BUYER']),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirm: z.string().min(1, 'Please confirm your password'),
    accept_terms: z.boolean().refine(v => v === true, 'You must accept the Terms & Conditions and Privacy Policy'),
  })
  .refine(values => values.password === values.confirm, {
    path: ['confirm'],
    message: 'Passwords do not match',
  })

export type RegisterFormValues = z.infer<typeof registerSchema>

const SERVER_FIELDS = ['first_name', 'last_name', 'username', 'email', 'password', 'role', 'accept_terms'] as const

/** Shows the API's per-field validation messages under the matching inputs. Returns true if any were shown. */
function applyServerErrors(err: unknown, setError: UseFormSetError<RegisterFormValues>): boolean {
  if (!axios.isAxiosError(err) || err.response?.status !== 400) return false
  const data = err.response.data as Record<string, unknown> | null
  if (!data || typeof data !== 'object') return false
  let applied = false
  for (const field of SERVER_FIELDS) {
    const value = data[field]
    const message = Array.isArray(value) ? String(value[0]) : typeof value === 'string' ? value : null
    if (message) {
      setError(field, { type: 'server', message })
      applied = true
    }
  }
  return applied
}

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate()
  const [serverError, setServerError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      first_name: '',
      last_name: '',
      username: '',
      email: '',
      role: 'BUYER',
      password: '',
      confirm: '',
      accept_terms: false,
    },
  })

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null)
    try {
      await authApi.register({
        username: values.username,
        email: values.email,
        first_name: values.first_name,
        last_name: values.last_name ?? '',
        password: values.password,
        role: values.role,
        accept_terms: values.accept_terms,
      })
      rememberTermsAccepted()
      navigate('/login', { replace: true, state: { registered: true } })
    } catch (err) {
      if (!applyServerErrors(err, setError)) {
        setServerError(extractApiError(err, 'Could not create your account. Please try again.'))
      }
    }
  }

  return (
    <div className="rv-login rv-black">
      <div className="rv-shell">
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

        <section className="rv-card">
          <h2>Create <span>Account</span></h2>
          <p className="rv-sub">Sign up to get started</p>

          {serverError && (
            <div className="rv-alert" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="rv-form" noValidate>
            <div className="rv-grid-2">
              <div>
                <input
                  type="text"
                  placeholder="First name"
                  autoComplete="given-name"
                  aria-label="First name"
                  className="rv-input rv-plain"
                  {...register('first_name')}
                />
                {errors.first_name && <p className="rv-err">{errors.first_name.message}</p>}
              </div>
              <div>
                <input
                  type="text"
                  placeholder="Last name"
                  autoComplete="family-name"
                  aria-label="Last name"
                  className="rv-input rv-plain"
                  {...register('last_name')}
                />
                {errors.last_name && <p className="rv-err">{errors.last_name.message}</p>}
              </div>
            </div>

            <div>
              <div className="rv-field">
                <span className="rv-ico"><UserIcon size={20} /></span>
                <input
                  type="text"
                  placeholder="Username"
                  autoComplete="username"
                  aria-label="Username"
                  className="rv-input"
                  {...register('username')}
                />
              </div>
              {errors.username && <p className="rv-err">{errors.username.message}</p>}
            </div>

            <div>
              <div className="rv-field">
                <span className="rv-ico"><Mail size={20} /></span>
                <input
                  type="email"
                  placeholder="Email address"
                  autoComplete="email"
                  aria-label="Email address"
                  className="rv-input"
                  {...register('email')}
                />
              </div>
              {errors.email && <p className="rv-err">{errors.email.message}</p>}
            </div>

            <div>
              <div className="rv-field">
                <span className="rv-ico"><Lock size={20} /></span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  autoComplete="new-password"
                  aria-label="Password"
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

            <div>
              <div className="rv-field">
                <span className="rv-ico"><Lock size={20} /></span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Confirm password"
                  autoComplete="new-password"
                  aria-label="Confirm password"
                  className="rv-input"
                  {...register('confirm')}
                />
              </div>
              {errors.confirm && <p className="rv-err">{errors.confirm.message}</p>}
            </div>

            <div>
              <label className="rv-check rv-terms">
                <input type="checkbox" {...register('accept_terms')} />
                <span>
                  I agree to the{' '}
                  <Link to="/terms" target="_blank" rel="noopener noreferrer" className="rv-link">Terms &amp; Conditions</Link>
                  {' '}and{' '}
                  <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="rv-link">Privacy Policy</Link>
                </span>
              </label>
              {errors.accept_terms && <p className="rv-err">{errors.accept_terms.message}</p>}
            </div>

            <button type="submit" disabled={isSubmitting} className="rv-btn">
              {isSubmitting ? <Loader2 size={18} className="rv-spin" /> : null}
              <span>Create Account</span>
              <ArrowRight size={18} />
            </button>
          </form>

          <p className="rv-signup">
            Already have an account?{' '}
            <Link to="/login" className="rv-link">Sign In</Link>
          </p>
        </section>
      </div>
    </div>
  )
}

export default RegisterPage
