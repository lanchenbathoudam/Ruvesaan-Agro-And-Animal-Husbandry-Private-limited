export const DEFAULT_AFTER_LOGIN = '/dashboard'
export const BUYER_PORTAL_PATH = '/portal'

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

/**
 * Home screen for a freshly signed-in account: Buyers go to their portal, other public
 * (self-registered) accounts to the Farm Store, farm staff to the page they asked for.
 */
export function getHomeAfterLogin(
  user: { role?: string | null; is_self_registered?: boolean },
  state: unknown,
): string {
  if (user.role === 'BUYER') return BUYER_PORTAL_PATH
  if (user.is_self_registered) return '/welcome'
  return getPostLoginTarget(state)
}
