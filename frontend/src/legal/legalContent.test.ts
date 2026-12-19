import { beforeEach, describe, expect, it } from 'vitest'
import {
  PRIVACY_SECTIONS,
  TERMS_ACCEPTED_KEY,
  TERMS_SECTIONS,
  TERMS_VERSION,
  hasAcceptedTerms,
  rememberTermsAccepted,
} from './legalContent'

describe('legal content', () => {
  it('has non-empty terms and privacy sections', () => {
    for (const sections of [TERMS_SECTIONS, PRIVACY_SECTIONS]) {
      expect(sections.length).toBeGreaterThan(5)
      for (const s of sections) {
        expect(s.heading.length).toBeGreaterThan(0)
        expect(s.body.length).toBeGreaterThan(0)
      }
    }
  })
})

describe('terms acceptance memory', () => {
  beforeEach(() => localStorage.clear())

  it('is false until accepted, then true', () => {
    expect(hasAcceptedTerms()).toBe(false)
    rememberTermsAccepted()
    expect(localStorage.getItem(TERMS_ACCEPTED_KEY)).toBe(TERMS_VERSION)
    expect(hasAcceptedTerms()).toBe(true)
  })

  it('asks again when the stored version is old', () => {
    localStorage.setItem(TERMS_ACCEPTED_KEY, 'old-version')
    expect(hasAcceptedTerms()).toBe(false)
  })
})
