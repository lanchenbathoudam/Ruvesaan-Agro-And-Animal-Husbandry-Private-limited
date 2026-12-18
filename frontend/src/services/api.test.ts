import { describe, it, expect } from 'vitest'
import { AxiosError } from 'axios'
import { extractApiError } from './api'

describe('extractApiError', () => {
  it('returns fallback for unknown values', () => {
    expect(extractApiError(null, 'Fallback message')).toBe('Fallback message')
  })

  it('returns Error message for standard Error instances', () => {
    expect(extractApiError(new Error('Network down'), 'Fallback')).toBe('Network down')
  })

  it('uses plain wording when the network is down', () => {
    const err = new AxiosError('Network Error', 'ERR_NETWORK')
    expect(extractApiError(err)).toMatch(/Cannot reach the server/)
  })

  it('uses plain wording on a timeout', () => {
    const err = new AxiosError('timeout of 15000ms exceeded', 'ECONNABORTED')
    expect(extractApiError(err)).toMatch(/taking too long/)
  })
})
