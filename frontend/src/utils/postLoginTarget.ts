export const DEFAULT_AFTER_LOGIN = '/dashboard'

/**
 * Where to go after signing in. ProtectedLayout passes the page the visitor
 * tried to open as router state `{ from }`; anything that is not a plain in-app
 * path falls back to the dashboard.
 */
export function getPostLoginTarget(state: unknown): string {
  const from = (state as { from?: { pathname?: unknown; search?: unknown; hash?: unknown } } | null)?.from
  const pathname = typeof from?.pathname === 'string' ? from.pathname : ''
  if (!pathname.startsWith('/') || pathname.startsWith('//') || pathname.includes('\\')) return DEFAULT_AFTER_LOGIN
  if (pathname === '/' || pathname === '/login') return DEFAULT_AFTER_LOGIN
  const search = typeof from?.search === 'string' ? from.search : ''
  const hash = typeof from?.hash === 'string' ? from.hash : ''
  return `${pathname}${search}${hash}`
}
