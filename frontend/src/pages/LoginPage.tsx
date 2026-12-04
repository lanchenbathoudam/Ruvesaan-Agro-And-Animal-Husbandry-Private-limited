import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Milk, ArrowRight, Lock, User as UserIcon, AlertCircle, Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const loginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
})

type LoginFormValues = z.infer<typeof loginSchema>

export const LoginPage: React.FC = () => {
  const { loginWithCredentials, loginAsRole } = useAuth()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState<string | null>(null)
  const [quickLoadingRole, setQuickLoadingRole] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: 'owner', password: '' },
  })

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null)
    try {
      await loginWithCredentials(values.username, values.password)
      navigate('/')
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Login failed. Check your credentials.')
    }
  }

  const handleQuickDemoLogin = async (role: 'ADMIN' | 'RECORDER' | 'VIEWER', username: string) => {
    setServerError(null)
    setQuickLoadingRole(role)
    setValue('username', username)
    try {
      await loginAsRole(role)
      navigate('/')
    } catch (err) {
      setServerError(
        err instanceof Error
          ? err.message
          : 'Could not sign in. Make sure the Django server is running and seeded.'
      )
    } finally {
      setQuickLoadingRole(null)
    }
  }

  return (
    <div className="landing-canvas dark">
      {/* Atmospheric auroras: sky, white, pale sky */}
      <div className="landing-aurora landing-aurora--sky"   style={{ top: '-18%', left: '-10%', width: '46rem', height: '30rem' }} />
      <div className="landing-aurora landing-aurora--white" style={{ top: '30%', right: '-12%', width: '40rem', height: '28rem', animationDelay: '-9s' }} />
      <div className="landing-aurora landing-aurora--pale"  style={{ bottom: '-20%', left: '25%', width: '44rem', height: '26rem', animationDelay: '-16s' }} />

      <div className="min-h-full flex items-center justify-center p-4 pt-[max(1rem,var(--sat))] pb-[max(1rem,var(--sab))] relative z-10">
      <div className="relative z-10 w-full max-w-md glass rounded-[26px] p-5 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="icon-chip icon-chip-emerald !w-14 !h-14 !rounded-[1.25rem] mx-auto">
            <Milk size={28} className="text-white" />
          </div>
          <h2 className="text-3xl font-bold text-neutral-900 dark:text-white tracking-[0.12em] uppercase">
            DairyTrack
          </h2>
          <p className="subtitle text-base text-neutral-500 dark:text-neutral-400">
            Dairy Farm Production & Management Operations System
          </p>
        </div>

        {serverError && (
          <div className="p-3 rounded-2xl bg-white/5 border border-white/20 text-neutral-100 text-xs flex items-start gap-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 text-xs">
          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">
              Username
            </label>
            <div className="relative">
              <UserIcon size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                placeholder="owner"
                {...register('username')}
                className="w-full pl-9 pr-3.5 py-2.5 rounded-2xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
              />
            </div>
            {errors.username && (
              <p className="text-[11px] text-neutral-300 mt-1">{errors.username.message}</p>
            )}
          </div>

          <div>
            <label className="block text-neutral-600 dark:text-neutral-300 font-semibold mb-1">
              Password
            </label>
            <div className="relative">
              <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="password"
                placeholder="Enter password"
                {...register('password')}
                className="w-full pl-9 pr-3.5 py-2.5 rounded-2xl glass text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
              />
            </div>
            {errors.password && (
              <p className="text-[11px] text-neutral-300 mt-1">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting || Boolean(quickLoadingRole)}
            className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-emerald-500/30 transition-all hover:-translate-y-0.5 cursor-pointer flex items-center justify-center gap-2"
          >
            {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : null}
            <span>Sign In to DairyTrack</span>
            <ArrowRight size={16} />
          </button>
        </form>

        <div className="pt-2 border-t border-black/5 dark:border-white/10 space-y-2">
          <p className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider text-center">
            Quick Role Demo Sign-In
          </p>
          <div className="grid grid-cols-3 gap-2 text-[11px]">
            {[
              { role: 'ADMIN' as const, user: 'owner', label: 'Owner (Admin)' },
              { role: 'RECORDER' as const, user: 'recorder', label: 'Staff (Recorder)' },
              { role: 'VIEWER' as const, user: 'viewer', label: 'Family (Viewer)' },
            ].map(item => (
              <button
                key={item.role}
                type="button"
                disabled={isSubmitting || Boolean(quickLoadingRole)}
                onClick={() => handleQuickDemoLogin(item.role, item.user)}
                className="p-2 rounded-xl glass hover:bg-emerald-500/15 border border-white/40 dark:border-white/10 font-semibold text-neutral-700 dark:text-neutral-200 cursor-pointer transition-all flex items-center justify-center gap-1"
              >
                {quickLoadingRole === item.role ? <Loader2 size={12} className="animate-spin" /> : null}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        <p className="text-[10px] text-center text-neutral-400">
          Protected with JWT authentication & exact Decimal ledger accounting.
        </p>
      </div>
      </div>
    </div>
  )
}

export default LoginPage
