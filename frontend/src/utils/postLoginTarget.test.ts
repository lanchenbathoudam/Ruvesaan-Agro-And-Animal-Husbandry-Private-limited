import { describe, expect, it } from 'vitest'
import { DEFAULT_AFTER_LOGIN, getPostLoginTarget } from './postLoginTarget'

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
