import { describe, it, expect } from 'vitest'
import { extractApiError } from './api'

describe('extractApiError', () => {
  it('returns fallback for unknown values', () => {
    expect(extractApiError(null, 'Fallback message')).toBe('Fallback message')
  })

  it('returns Error message for standard Error instances', () => {
    expect(extractApiError(new Error('Network down'), 'Fallback')).toBe('Network down')
  })
})
