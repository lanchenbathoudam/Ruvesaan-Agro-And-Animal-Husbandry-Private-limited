import { describe, expect, it } from 'vitest'
import { DEFAULT_AFTER_LOGIN, getHomeAfterLogin, getPostLoginTarget } from './postLoginTarget'

describe('getPostLoginTarget', () => {
  it('returns the page the visitor asked for, with query and hash', () => {
    expect(getPostLoginTarget({ from: { pathname: '/cows', search: '?q=gauri', hash: '#top' } })).toBe('/cows?q=gauri#top')
  })

  it('falls back to the dashboard with no state', () => {
    expect(getPostLoginTarget(null)).toBe(DEFAULT_AFTER_LOGIN)
    expect(getPostLoginTarget(undefined)).toBe(DEFAULT_AFTER_LOGIN)
    expect(getPostLoginTarget({})).toBe(DEFAULT_AFTER_LOGIN)
  })

  it('never loops back to login or lands on the public home page', () => {
    expect(getPostLoginTarget({ from: { pathname: '/login' } })).toBe(DEFAULT_AFTER_LOGIN)
    expect(getPostLoginTarget({ from: { pathname: '/' } })).toBe(DEFAULT_AFTER_LOGIN)
  })

  it('rejects anything that is not a plain in-app path', () => {
    expect(getPostLoginTarget({ from: { pathname: '//evil.example' } })).toBe(DEFAULT_AFTER_LOGIN)
    expect(getPostLoginTarget({ from: { pathname: 'https://evil.example' } })).toBe(DEFAULT_AFTER_LOGIN)
    expect(getPostLoginTarget({ from: { pathname: '/\\evil' } })).toBe(DEFAULT_AFTER_LOGIN)
    expect(getPostLoginTarget({ from: { pathname: 42 } })).toBe(DEFAULT_AFTER_LOGIN)
  })
})

describe('getHomeAfterLogin', () => {
  const state = { from: { pathname: '/cows' } }
  it('sends Buyers to the portal, even from a staff page they tried to open', () => {
    expect(getHomeAfterLogin({ role: 'BUYER', is_self_registered: false }, state)).toBe('/portal')
    expect(getHomeAfterLogin({ role: 'BUYER', is_self_registered: true }, state)).toBe('/portal')
  })
  it('sends other public accounts to the store and staff to where they were going', () => {
    expect(getHomeAfterLogin({ role: 'VIEWER', is_self_registered: true }, state)).toBe('/welcome')
    expect(getHomeAfterLogin({ role: 'RECORDER', is_self_registered: false }, state)).toBe('/cows')
  })
})
