import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios'

export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api'

export const USER_STORAGE_KEY = 'dairytrack_user'
/** Fired when the session can no longer be refreshed, so the app can sign the user out. */
export const SESSION_EXPIRED_EVENT = 'dairytrack:session-expired'

// Tokens are HttpOnly cookies set by the server. Remove any left in storage by older versions.
localStorage.removeItem('dairytrack_access_token')
localStorage.removeItem('dairytrack_refresh_token')

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
  // Django expects its CSRF cookie echoed back in this header on every write.
  xsrfCookieName: 'csrftoken',
  xsrfHeaderName: 'X-CSRFToken',
})

let refreshing: Promise<unknown> | null = null

/** One refresh at a time, across tabs where the browser supports it: each refresh token works only once. */
function refreshSession(): Promise<unknown> {
  if (!refreshing) {
    const run = () => apiClient.post('/auth/refresh/')
    const locked = navigator.locks ? navigator.locks.request('dairytrack-refresh', run) : run()
    refreshing = Promise.resolve(locked).finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

apiClient.interceptors.response.use(
  response => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      originalRequest.url?.includes('/auth/login/') ||
      originalRequest.url?.includes('/auth/refresh/')
    ) {
      return Promise.reject(error)
    }

    originalRequest._retry = true
    try {
      await refreshSession()
    } catch {
      localStorage.removeItem(USER_STORAGE_KEY)
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
      return Promise.reject(error)
    }
    return apiClient(originalRequest)
  }
)

export function extractApiError(error: unknown, fallback = 'An unexpected error occurred.'): string {
  if (axios.isAxiosError(error)) {
    // Phase 4.3: plain wording for weak or lost connections instead of "Network Error".
    if (!error.response) {
      if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
        return 'The server is taking too long to respond. Check your signal and try again.'
      }
      return 'Cannot reach the server. Check your internet connection and try again.'
    }
    const data = error.response?.data as Record<string, unknown> | undefined
    if (data) {
      if (typeof data.detail === 'string') return data.detail
      if (typeof data.error === 'string') return data.error
      const firstKey = Object.keys(data)[0]
      if (firstKey) {
        const val = data[firstKey]
        if (Array.isArray(val) && typeof val[0] === 'string') {
          return `${firstKey}: ${val[0]}`
        }
        if (typeof val === 'string') {
          return `${firstKey}: ${val}`
        }
      }
    }
    if (error.message) return error.message
  }
  if (error instanceof Error) return error.message
  return fallback
}
