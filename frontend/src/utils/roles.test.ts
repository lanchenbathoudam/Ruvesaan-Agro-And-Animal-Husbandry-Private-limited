import { describe, expect, it } from 'vitest'
import { getRoleInfo } from './roles'

describe('getRoleInfo', () => {
  it.each([
    ['ADMIN', 'Farm Administrator'],
    ['RECORDER', 'Milking Recorder'],
    ['VIEWER', 'Read-Only Viewer'],
    ['BUYER', 'Buyer'],
  ])('labels %s', (role, label) => {
    expect(getRoleInfo(role).label).toBe(label)
  })

  it('never calls a buyer read-only viewer or claims farm-record access', () => {
    expect(getRoleInfo('BUYER').label).not.toMatch(/viewer/i)
    expect(getRoleInfo('BUYER').access).toMatch(/not available/i)
  })

  it('handles unknown and missing roles', () => {
    expect(getRoleInfo('AUDITOR').label).toBe('Unknown role (AUDITOR)')
    expect(getRoleInfo(undefined).label).toBe('No role assigned')
    expect(getRoleInfo(null).access).toMatch(/not recognised/)
  })
})
