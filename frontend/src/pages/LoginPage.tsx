import React, { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'motion/react'
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Moon,
  Sun,
  User as UserIcon,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import AmbientBackground from '../components/AmbientBackground'
import { getPostLoginTarget } from '../utils/postLoginTarget'
import { hasAcceptedTerms, rememberTermsAccepted } from '../legal/legalContent'
import { useReducedMotion } from '../landing/hooks/useReducedMotion'
import { fadeUp, reducedVariants, stagger } from '../landing/lib/motionPresets'

const loginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
  remember: z.boolean().optional(),
  accept_terms: z
    .boolean()
    .refine(v => v === true, 'Please accept the Terms & Conditions and Privacy Policy to continue'),
})

type LoginFormValues = z.infer<typeof loginSchema>

const GoogleIcon = () => (
  <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
    <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
)

const MicrosoftIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    <rect x="1" y="1" width="10" height="10" fill="#F25022" />
    <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
    <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
    <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
  </svg>
)

const AppleIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" className="fill-neutral-900 dark:fill-white" aria-hidden="true">
    <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
  </svg>
)

// ---- Liquid glass building blocks (Tailwind only) ----
const EDGE = 'shadow-[inset_0_2px_3px_rgba(255,255,255,0.75),inset_0_-3px_8px_rgba(255,255,255,0.18),0_10px_22px_-12px_rgba(2,60,120,0.45)]'

const fieldCls =
  'w-full h-12 pl-12 pr-4 rounded-full text-[15px] text-neutral-900 dark:text-white ' +
  'placeholder:text-neutral-500/80 dark:placeholder:text-white/40 ' +
  'bg-white/30 dark:bg-white/[0.07] backdrop-blur-md backdrop-saturate-150 ' +
  `border border-white/60 dark:border-white/15 ${EDGE} ` +
  'outline-none transition-all focus:bg-white/50 dark:focus:bg-white/10 focus:border-white focus:ring-4 focus:ring-sky-400/30'

const orbCls =
  'flex h-12 w-12 items-center justify-center rounded-full cursor-pointer ' +
  'bg-white/35 dark:bg-white/10 backdrop-blur-md backdrop-saturate-150 ' +
  `border border-white/70 dark:border-white/20 ${EDGE} ` +
  'transition-all duration-300 hover:-translate-y-1 hover:scale-105 active:scale-95'

const linkCls = 'font-semibold text-sky-700 hover:underline dark:text-sky-300'
const errCls = 'mt-1 ml-4 text-xs font-medium text-rose-600 dark:text-rose-400'

export const LoginPage: React.FC = () => {
  const { loginWithCredentials } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const reduced = useReducedMotion()
  const [serverError, setServerError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(() =>
    (location.state as { registered?: boolean } | null)?.registered
      ? 'Account created. Sign in to continue.'
      : null,
  )
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: 'owner', password: '', remember: false, accept_terms: hasAcceptedTerms() },
  })

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null)
    setNotice(null)
    try {
      const signedIn = await loginWithCredentials(values.username, values.password)
      rememberTermsAccepted()
      navigate(signedIn.is_self_registered ? '/welcome' : getPostLoginTarget(location.state), { replace: true })
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Login failed. Check your credentials.')
    }
  }

  const showNotice = (msg: string) => {
    setServerError(null)
    setNotice(msg)
  }

  const busy = isSubmitting

  // Light that follows the pointer across the glass
  const onGlassMove = (e: React.PointerEvent<HTMLElement>) => {
    if (reduced) return
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`)
    e.currentTarget.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`)
  }

  const up = reduced ? reducedVariants : fadeUp

  // Slow colour orbs behind the glass so there is something to refract
  const drift = (x: number[], y: number[], d: number) =>
    reduced ? undefined : { animate: { x, y }, transition: { duration: d, repeat: Infinity, ease: 'easeInOut' as const, repeatType: 'mirror' as const } }

  return (
    <div className="app-shell relative min-h-dvh overflow-x-hidden bg-transparent">
      <AmbientBackground />

      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <motion.div
          className="absolute -left-24 top-[8%] h-[26rem] w-[26rem] rounded-full bg-sky-300/60 blur-3xl dark:bg-sky-500/25"
          {...drift([0, 90, 20], [0, 60, 120], 16)}
        />
        <motion.div
          className="absolute right-[6%] top-[12%] h-[24rem] w-[24rem] rounded-full bg-blue-500/40 blur-3xl dark:bg-blue-600/25"
          {...drift([0, -80, -20], [0, 90, 30], 19)}
        />
        <motion.div
          className="absolute bottom-[-8%] left-[38%] h-[22rem] w-[22rem] rounded-full bg-white/70 blur-3xl dark:bg-sky-300/10"
          {...drift([0, 70, -60], [0, -50, -90], 22)}
        />
      </div>

      {/* Theme toggle (same control as the app top bar) */}
      <div className="absolute right-4 top-4 z-20">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="glass-pill glass-interactive flex h-11 w-11 items-center justify-center text-neutral-600 dark:text-neutral-300 cursor-pointer sm:h-9 sm:w-9"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>

      <div className="relative z-10 mx-auto flex min-h-dvh w-full items-center justify-center px-4 py-14 pl-[max(1rem,var(--sal))] pr-[max(1rem,var(--sar))]">
        {/* ---------- Liquid glass card ---------- */}
        <motion.section
          initial="hidden"
          animate="visible"
          variants={reduced ? reducedVariants : stagger(0.06, 0.1)}
          onPointerMove={onGlassMove}
          className={
            'relative isolate mx-auto w-full max-w-md overflow-hidden rounded-[2.5rem] p-6 sm:p-8 ' +
            'bg-white/25 dark:bg-white/[0.06] backdrop-blur-2xl backdrop-saturate-[1.8] ' +
            'border border-white/60 dark:border-white/15 ' +
            'shadow-[inset_0_2px_2px_rgba(255,255,255,0.95),inset_0_-2px_3px_rgba(255,255,255,0.35),inset_0_0_32px_rgba(255,255,255,0.25),0_30px_70px_-20px_rgba(14,80,140,0.45)] ' +
            'dark:shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.3),inset_0_0_28px_rgba(255,255,255,0.05),0_30px_70px_-20px_rgba(0,0,0,0.8)]'
          }
        >
          {/* specular layers: static top-left gloss, pointer light, slow sheen */}
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-linear-to-br from-white/60 via-white/5 to-white/25 dark:from-white/15 dark:to-white/5" />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-[radial-gradient(circle_at_var(--mx,25%)_var(--my,0%),rgba(255,255,255,0.55),transparent_45%)] dark:bg-[radial-gradient(circle_at_var(--mx,25%)_var(--my,0%),rgba(255,255,255,0.18),transparent_45%)]"
          />
          {!reduced && (
            <motion.span
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 bottom-[-2.5rem] left-0 -z-10 w-1/3 -skew-x-12 bg-linear-to-r from-transparent via-white/25 to-transparent dark:via-white/10"
              initial={{ x: '-150%' }}
              animate={{ x: '450%' }}
              transition={{ duration: 3.2, delay: 1.5, repeat: Infinity, repeatDelay: 6, ease: 'easeInOut' }}
            />
          )}

          <motion.div variants={up} className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-neutral-900 dark:text-white">
              Welcome <span className="text-sky-700 dark:text-sky-300">Back</span>
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">Sign in to continue</p>
          </motion.div>

          {serverError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-800 backdrop-blur-md dark:text-rose-200"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-500" />
              <span>{serverError}</span>
            </div>
          )}
          {notice && (
            <div
              role="status"
              className="mt-5 flex items-start gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-900 backdrop-blur-md dark:text-sky-200"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0 text-sky-600" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <motion.div variants={up}>
              <div className="group relative">
                <UserIcon
                  size={18}
                  className="pointer-events-none absolute left-5 top-1/2 z-10 -translate-y-1/2 text-neutral-600 dark:text-neutral-300 transition-colors group-focus-within:text-sky-700"
                />
                <input
                  id="login-username"
                  type="text"
                  placeholder="Username"
                  aria-label="Username"
                  autoComplete="username"
                  className={fieldCls}
                  {...register('username')}
                />
              </div>
              {errors.username && <p className={errCls}>{errors.username.message}</p>}
            </motion.div>

            <motion.div variants={up}>
              <div className="group relative">
                <Lock
                  size={18}
                  className="pointer-events-none absolute left-5 top-1/2 z-10 -translate-y-1/2 text-neutral-600 dark:text-neutral-300 transition-colors group-focus-within:text-sky-700"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  aria-label="Password"
                  autoComplete="current-password"
                  className={`${fieldCls} !pr-12`}
                  {...register('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-white/50 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
              {errors.password && <p className={errCls}>{errors.password.message}</p>}
            </motion.div>

            <motion.div variants={up} className="flex items-center justify-between px-1 text-sm">
              <label className="flex cursor-pointer items-center gap-2 text-neutral-800 dark:text-neutral-200">
                <input type="checkbox" className="h-4 w-4 cursor-pointer accent-sky-600" {...register('remember')} />
                Remember me
              </label>
              <button
                type="button"
                className="font-medium text-sky-700 hover:underline dark:text-sky-300 cursor-pointer"
                onClick={() => showNotice('Password reset: please contact the farm owner/admin to reset your password.')}
              >
                Forgot Password?
              </button>
            </motion.div>

            <motion.div variants={up} className="px-1">
              <label className="flex cursor-pointer items-start gap-2 text-[13px] leading-snug text-neutral-800 dark:text-neutral-200">
                <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-sky-600" {...register('accept_terms')} />
                <span>
                  I agree to the{' '}
                  <Link to="/terms" target="_blank" rel="noopener noreferrer" className={linkCls}>Terms &amp; Conditions</Link>
                  {' '}and{' '}
                  <Link to="/privacy" target="_blank" rel="noopener noreferrer" className={linkCls}>Privacy Policy</Link>
                </span>
              </label>
              {errors.accept_terms && <p className={errCls}>{errors.accept_terms.message}</p>}
            </motion.div>

            <motion.div variants={up}>
              <button
                type="submit"
                disabled={busy}
                className={
                  'group relative inline-flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-full cursor-pointer ' +
                  'bg-linear-to-b from-sky-400 to-sky-700 text-[15px] font-semibold text-white ' +
                  'border border-white/50 ' +
                  'shadow-[inset_0_2px_2px_rgba(255,255,255,0.7),inset_0_-4px_8px_rgba(3,60,110,0.35),0_14px_28px_-10px_rgba(2,100,170,0.7)] ' +
                  'transition-all duration-300 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98] ' +
                  'disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 ' +
                  'before:pointer-events-none before:absolute before:inset-x-3 before:top-0 before:h-1/2 before:rounded-b-full before:bg-linear-to-b before:from-white/55 before:to-transparent'
                }
              >
                {busy ? <Loader2 size={18} className="relative animate-spin" /> : null}
                <span className="relative">Sign In</span>
                <ArrowRight size={18} className="relative transition-transform group-hover:translate-x-1" />
              </button>
            </motion.div>
          </form>

          <motion.div variants={up} className="my-5 flex items-center gap-3 text-xs text-neutral-600 dark:text-neutral-300">
            <span className="h-px flex-1 bg-linear-to-r from-transparent to-white/80 dark:to-white/25" />
            or continue with
            <span className="h-px flex-1 bg-linear-to-l from-transparent to-white/80 dark:to-white/25" />
          </motion.div>

          <motion.div variants={up} className="flex justify-center gap-4">
            {[
              { label: 'Google', icon: <GoogleIcon /> },
              { label: 'Microsoft', icon: <MicrosoftIcon /> },
              { label: 'Apple', icon: <AppleIcon /> },
            ].map(p => (
              <button
                key={p.label}
                type="button"
                aria-label={`Continue with ${p.label}`}
                onClick={() => showNotice(`${p.label} sign-in is coming soon.`)}
                className={orbCls}
              >
                {p.icon}
              </button>
            ))}
          </motion.div>

          <motion.p variants={up} className="mt-5 text-center text-sm text-neutral-700 dark:text-neutral-300">
            Don&apos;t have an account?{' '}
            <Link to="/register" className={linkCls}>
              Sign Up
            </Link>
          </motion.p>
        </motion.section>
      </div>
    </div>
  )
}

export default LoginPage
