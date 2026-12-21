import axios from 'axios'
import { ACCESS_TOKEN_KEY, REFRESH_TOKEN_KEY, apiClient, extractApiError } from './api'

export const PASSWORD_RULES = 'At least 8 characters. Not a common password, not all numbers, not too similar to your username or email.'

/** Server message without the "new_password:" style prefix; joins the first few validator messages. */
export function passwordErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error) && error.response?.data && typeof error.response.data === 'object') {
    const data = error.response.data as Record<string, unknown>
    if (typeof data.detail === 'string') return data.detail
    for (const key of ['new_password', 'old_password', 'email', 'non_field_errors']) {
      const val = data[key]
      if (Array.isArray(val) && val.every(v => typeof v === 'string') && val.length) return val.slice(0, 3).join(' ')
    }
  }
  return extractApiError(error, fallback)
}

export const passwordApi = {
  /** Signed-in user changes password. The server revokes older sessions and returns a fresh token pair, which we store. */
  async change(oldPassword: string, newPassword: string): Promise<void> {
    const res = await apiClient.post<{ access: string; refresh: string }>('/auth/password/change/', {
      old_password: oldPassword,
      new_password: newPassword,
    })
    localStorage.setItem(ACCESS_TOKEN_KEY, res.data.access)
    localStorage.setItem(REFRESH_TOKEN_KEY, res.data.refresh)
  },
  async requestReset(email: string): Promise<string> {
    const res = await apiClient.post<{ detail: string }>('/auth/password/reset/', { email })
    return res.data.detail
  },
  async confirmReset(uid: string, token: string, newPassword: string): Promise<string> {
    const res = await apiClient.post<{ detail: string }>('/auth/password/reset/confirm/', {
      uid,
      token,
      new_password: newPassword,
    })
    return res.data.detail
  },
}
