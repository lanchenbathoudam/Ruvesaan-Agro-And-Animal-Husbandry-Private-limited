import React, { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'motion/react'
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, User as UserIcon } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import HeroBackdrop from '../components/HeroBackdrop'
import { getPostLoginTarget } from '../utils/postLoginTarget'
import { hasAcceptedTerms, rememberTermsAccepted } from '../legal/legalContent'
import { useReducedMotion } from '../landing/hooks/useReducedMotion'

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
  <svg width="22" height="22" viewBox="0 0 24 24" className="fill-white" aria-hidden="true">
    <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
  </svg>
)

const fieldCls =
  'w-full h-[3.2rem] rounded-full pl-12 pr-4 text-[15px] text-white placeholder:text-white/50 ' +
  'bg-gradient-to-b from-white/[0.09] to-black/30 border border-white/20 outline-none backdrop-blur-md ' +
  'shadow-[inset_0_1px_1px_rgba(255,255,255,0.14),inset_0_-1px_6px_rgba(0,0,0,0.4)] transition-all ' +
  'focus:border-[#6cf254] focus:shadow-[0_0_0_2px_rgba(91,224,74,0.25),0_0_18px_rgba(91,224,74,0.35),inset_0_1px_1px_rgba(255,255,255,0.14)]'

const checkCls = 'cursor-pointer accent-[#4cd63a]'
const linkCls = 'font-medium text-[#7dff5a] hover:underline'
const errCls = 'mt-1 text-xs font-medium text-[#ff9b9b]'

export const LoginPage: React.FC = () => {
  const { loginWithCredentials } = useAuth()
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

  return (
    <div className="relative isolate min-h-dvh overflow-x-hidden bg-[#020a05] font-sans text-white">
      {/* Same hero as the home page: the R stands left, the form sits on the right (stacked on phones) */}
      <HeroBackdrop
        subjectClassName="left-1/2 -translate-x-1/2 top-[9vh] h-[28vh] w-auto lg:left-[28%] lg:top-auto lg:bottom-[6vh] lg:h-[76vh]"
        nameClassName="top-[9vh] lg:top-[11%]"
      />

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-7xl items-end justify-center px-4 pb-8 pt-[40vh] lg:items-center lg:justify-end lg:px-[6vw] lg:pb-0 lg:pt-[10vh]">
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
            Welcome <span className="text-[#5be04a]">back</span>
          </h2>
          <p className="mt-1 text-sm text-white/90">Sign in to continue</p>

          {serverError && (
            <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-[#ff6b6b]/40 bg-[#ff4d4d]/10 p-3 text-xs text-[#ffb3b3]">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}
          {notice && (
            <div role="status" className="mt-5 flex items-start gap-2 rounded-xl border border-[#f2b705]/40 bg-[#f2b705]/10 p-3 text-xs text-[#ffe08a]">
              <AlertCircle size={16} className="mt-0.5 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <div>
              <div className="relative">
                <UserIcon size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/90" />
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
            </div>

            <div>
              <div className="relative">
                <Lock size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/90" />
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
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  {showPassword ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>
              {errors.password && <p className={errCls}>{errors.password.message}</p>}
            </div>

            <div className="flex items-center justify-between text-[13.5px]">
              <label className="flex cursor-pointer items-center gap-2 text-white/90">
                <input type="checkbox" className={`h-4 w-4 ${checkCls}`} {...register('remember')} />
                Remember me
              </label>
              <button
                type="button"
                className={`${linkCls} cursor-pointer`}
                onClick={() => showNotice('Password reset: please contact the farm owner/admin to reset your password.')}
              >
                Forgot Password?
              </button>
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

            <button
              type="submit"
              disabled={busy}
              className="group relative inline-flex h-[3.2rem] w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-full border border-[#7dff5a]/70 bg-[linear-gradient(180deg,rgba(255,255,255,0.30)_0%,rgba(255,255,255,0.05)_45%,rgba(0,0,0,0.10)_100%),linear-gradient(90deg,#14561a_0%,#2a9a2b_50%,#14561a_100%)] text-[15px] font-semibold text-white shadow-[0_0_20px_rgba(91,224,74,0.5),inset_0_1.5px_1px_rgba(255,255,255,0.5),inset_0_-3px_8px_rgba(0,40,0,0.4)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60">
              {busy ? <Loader2 size={18} className="animate-spin" /> : null}
              <span>Sign In</span>
              <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-white/75">
            <span className="h-px flex-1 bg-white/25" />
            or continue with
            <span className="h-px flex-1 bg-white/25" />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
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
                className="flex h-11 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-gradient-to-b from-white/[0.08] to-black/40 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)] transition-all hover:border-[#7dff5a]/60 hover:shadow-[0_0_16px_rgba(91,224,74,0.35)]"
              >
                {p.icon}
              </button>
            ))}
          </div>

          <p className="mt-5 text-center text-[13.5px] text-white">
            Don&apos;t have an account?{' '}
            <Link to="/register" className={`${linkCls} font-semibold`}>
              Sign Up
            </Link>
          </p>
        </motion.section>
      </div>
    </div>
  )
}

export default LoginPage
