import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm, type UseFormSetError } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import axios from 'axios'
import { motion } from 'motion/react'
import { AlertCircle, Eye, EyeOff, Lock, Mail, User as UserIcon } from 'lucide-react'
import { authApi } from '../services/dairyApi'
import { extractApiError } from '../services/api'
import { rememberTermsAccepted } from '../legal/legalContent'
import HeroBackdrop from '../components/HeroBackdrop'
import FieldTick from '../components/FieldTick'
import SendButton, { type SendStatus } from '../components/SendButton'
import { useReducedMotion } from '../landing/hooks/useReducedMotion'

const fieldCls =
  'w-full h-[3.2rem] rounded-full pl-12 pr-4 text-[15px] text-white placeholder:text-white/50 ' +
  'bg-gradient-to-b from-white/[0.09] to-black/30 border border-white/20 outline-none backdrop-blur-md ' +
  'shadow-[inset_0_1px_1px_rgba(255,255,255,0.14),inset_0_-1px_6px_rgba(0,0,0,0.4)] transition-all ' +
  'focus:border-[#6cf254] focus:shadow-[0_0_0_2px_rgba(91,224,74,0.25),0_0_18px_rgba(91,224,74,0.35),inset_0_1px_1px_rgba(255,255,255,0.14)]'

const checkCls = 'cursor-pointer accent-[#4cd63a]'
const linkCls = 'font-medium text-[#7dff5a] hover:underline'
const errCls = 'mt-1 text-xs font-medium text-[#ff9b9b]'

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
  const reduced = useReducedMotion()
  const [serverError, setServerError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [sent, setSent] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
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
      setSent(true)
      await new Promise(resolve => setTimeout(resolve, 600))
      navigate('/login', { replace: true, state: { registered: true } })
    } catch (err) {
      if (!applyServerErrors(err, setError)) {
        setServerError(extractApiError(err, 'Could not create your account. Please try again.'))
      }
    }
  }

  const v = watch()
  const status: SendStatus = sent ? 'sent' : isSubmitting ? 'sending' : 'idle'
  const passwordOk = (v.password?.length ?? 0) >= 8
  const ok = {
    first_name: !!v.first_name?.trim() && !errors.first_name,
    username: /^[\w.@+-]{3,150}$/.test(v.username?.trim() ?? '') && !errors.username,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email?.trim() ?? '') && !errors.email,
    password: passwordOk && !errors.password,
    confirm: passwordOk && !!v.confirm && v.confirm === v.password && !errors.confirm,
  }

  return (
    <div className="relative isolate min-h-dvh overflow-x-hidden bg-[#020a05] font-sans text-white">
      <HeroBackdrop
        subjectClassName="left-1/2 -translate-x-1/2 top-[9vh] h-[28vh] w-auto lg:left-[28%] lg:top-auto lg:bottom-[6vh] lg:h-[76vh]"
        nameClassName="top-[9vh] lg:top-[11%]"
      />

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-7xl items-end justify-center px-4 pb-8 pt-[40vh] lg:items-center lg:justify-end lg:px-[6vw] lg:pb-6 lg:pt-[10vh]">
        <motion.section
          initial={reduced ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className={
            'relative isolate w-full max-w-[24rem] overflow-hidden rounded-[2.1rem] p-7 ' +
            'border border-[#6cf254]/60 backdrop-blur-xl ' +
            'bg-[linear-gradient(160deg,rgba(30,80,28,0.55)_0%,rgba(2,22,8,0.72)_42%,rgba(1,14,5,0.82)_100%)] ' +
            'shadow-[0_0_0_1px_rgba(120,255,90,0.10),0_0_34px_rgba(80,235,60,0.42),0_24px_60px_-20px_rgba(0,0,0,0.7),inset_0_1.5px_1px_rgba(255,255,255,0.35),inset_0_0_26px_rgba(80,235,60,0.22)]'
          }
        >
          {/* glossy glass highlights */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-[radial-gradient(120%_40%_at_10%_-6%,rgba(255,255,255,0.16),transparent_60%),radial-gradient(70%_40%_at_100%_100%,rgba(91,224,74,0.22),transparent_70%)]"
          />
          <img
            src="/ruvessan-logo-r.png"
            alt=""
            aria-hidden="true"
            className="absolute right-6 top-5 h-12 w-auto drop-shadow-[0_0_10px_rgba(120,255,80,0.5)]"
          />
          <h2 className="!font-sans pt-6 text-[1.8rem] font-bold leading-tight tracking-tight">
            Create <span className="text-[#5be04a]">Account</span>
          </h2>
          <p className="mt-1 text-sm text-white/90">Sign up to get started</p>

          {serverError && (
            <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-[#ff6b6b]/40 bg-[#ff4d4d]/10 p-3 text-xs text-[#ffb3b3]">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="First name"
                    aria-label="First name"
                    autoComplete="given-name"
                    className={`${fieldCls} !pl-4 !pr-10`}
                    {...register('first_name')}
                  />
                  <FieldTick show={ok.first_name} className="right-3" />
                </div>
                {errors.first_name && <p className={errCls}>{errors.first_name.message}</p>}
              </div>
              <div>
                <input
                  type="text"
                  placeholder="Last name"
                  aria-label="Last name"
                  autoComplete="family-name"
                  className={`${fieldCls} !pl-4`}
                  {...register('last_name')}
                />
                {errors.last_name && <p className={errCls}>{errors.last_name.message}</p>}
              </div>
            </div>

            <div>
              <div className="relative">
                <UserIcon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/90" />
                <input
                  type="text"
                  placeholder="Username"
                  aria-label="Username"
                  autoComplete="username"
                  className={`${fieldCls} !pr-11`}
                  {...register('username')}
                />
                <FieldTick show={ok.username} />
              </div>
              {errors.username && <p className={errCls}>{errors.username.message}</p>}
            </div>

            <div>
              <div className="relative">
                <Mail size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/90" />
                <input
                  type="email"
                  placeholder="Email address"
                  aria-label="Email address"
                  autoComplete="email"
                  className={`${fieldCls} !pr-11`}
                  {...register('email')}
                />
                <FieldTick show={ok.email} />
              </div>
              {errors.email && <p className={errCls}>{errors.email.message}</p>}
            </div>

            <div>
              <div className="relative">
                <Lock size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/90" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  aria-label="Password"
                  autoComplete="new-password"
                  className={`${fieldCls} !pr-[4.75rem]`}
                  {...register('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
                <FieldTick show={ok.password} className="right-12" />
              </div>
              {errors.password && <p className={errCls}>{errors.password.message}</p>}
            </div>

            <div>
              <div className="relative">
                <Lock size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/90" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Confirm password"
                  aria-label="Confirm password"
                  autoComplete="new-password"
                  className={`${fieldCls} !pr-11`}
                  {...register('confirm')}
                />
                <FieldTick show={ok.confirm} />
              </div>
              {errors.confirm && <p className={errCls}>{errors.confirm.message}</p>}
            </div>

            <div>
              <label className="flex cursor-pointer items-start gap-2 text-[13px] leading-snug text-white/90">
                <input type="checkbox" className={`mt-0.5 h-4 w-4 shrink-0 ${checkCls}`} {...register('accept_terms')} />
                <span>
                  I agree to the{' '}
                  <Link to="/terms" target="_blank" rel="noopener noreferrer" className={linkCls}>Terms &amp; Conditions</Link>
                  {' '}and{' '}
                  <Link to="/privacy" target="_blank" rel="noopener noreferrer" className={linkCls}>Privacy Policy</Link>
                </span>
              </label>
              {errors.accept_terms && <p className={errCls}>{errors.accept_terms.message}</p>}
            </div>

            <SendButton status={status} label="Create Account" sendingLabel="Creating…" sentLabel="Account created" />
          </form>

          <p className="mt-5 text-center text-[13.5px] text-white">
            Already have an account?{' '}
            <Link to="/login" className={`${linkCls} font-semibold`}>
              Sign In
            </Link>
          </p>
        </motion.section>
      </div>
    </div>
  )
}

export default RegisterPage
