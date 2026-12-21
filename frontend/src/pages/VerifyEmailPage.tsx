import React from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import AuthShell from '../components/AuthShell'
import { cardCls, errBoxCls, linkCls, okBoxCls } from '../components/authStyles'
import { passwordErrorMessage } from '../services/passwordApi'
import { emailVerificationApi } from '../services/emailVerificationApi'

export const VerifyEmailPage: React.FC = () => {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''

  // Verifying is safe to repeat (the server answers "already verified"), so a plain query is fine.
  const result = useQuery({
    queryKey: ['verify-email', token],
    queryFn: () => emailVerificationApi.verify(token),
    enabled: Boolean(token),
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })

  return (
    <AuthShell>
      <section className={cardCls}>
        <h2 className="!font-sans text-[1.6rem] font-bold leading-tight">Verify your <span className="text-[#5be04a]">email</span></h2>
        {!token ? (
          <div role="alert" className={errBoxCls}>This verification link is incomplete. Open the link from your email again.</div>
        ) : result.isPending ? (
          <p role="status" className="mt-5 text-sm text-white/90">Verifying your email address…</p>
        ) : result.isError ? (
          <div role="alert" className={errBoxCls}>
            <span>{passwordErrorMessage(result.error, 'Could not verify your email. Try again.')}</span>
          </div>
        ) : (
          <div role="status" className={okBoxCls}>{result.data.detail}</div>
        )}
        <p className="mt-5 text-center text-[13.5px]">
          <Link to="/login" className={linkCls}>{result.isError || !token ? 'Go to sign in to request a new link' : 'Go to sign in'}</Link>
        </p>
      </section>
    </AuthShell>
  )
}

export default VerifyEmailPage
