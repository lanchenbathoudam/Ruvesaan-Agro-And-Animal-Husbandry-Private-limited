import { apiClient } from './api'

/** Thrown at sign-in when the password is right but the email address has not been verified yet. */
export class EmailNotVerifiedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EmailNotVerifiedError'
  }
}

export interface VerifyResult {
  detail: string
  already_verified: boolean
}

export const emailVerificationApi = {
  async verify(token: string): Promise<VerifyResult> {
    return (await apiClient.post<VerifyResult>('/auth/email/verify/', { token })).data
  },
  /** Ask for a new link. The server answers the same way whatever matches, so nothing is revealed about accounts. */
  async resend(who: { username?: string; email?: string }): Promise<string> {
    return (await apiClient.post<{ detail: string }>('/auth/email/resend/', who)).data.detail
  },
}
