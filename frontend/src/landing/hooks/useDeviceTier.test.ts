import { describe, expect, it } from 'vitest'
import { computeDeviceTier, type DeviceSignals } from './useDeviceTier'

const desktop: DeviceSignals = { reducedMotion: false, canHover: true, cores: 8, memoryGb: 8, saveData: false }

describe('computeDeviceTier', () => {
  it('gives a capable hover desktop the full tier', () => {
    expect(computeDeviceTier(desktop)).toBe('high')
  })

  it('treats unknown hardware hints (Safari, Firefox) as capable', () => {
    expect(computeDeviceTier({ ...desktop, cores: undefined, memoryGb: undefined })).toBe('high')
  })

  it('drops to low for reduced motion, even on a fast desktop', () => {
    expect(computeDeviceTier({ ...desktop, reducedMotion: true })).toBe('low')
  })

  it('drops to low when Data Saver is on', () => {
    expect(computeDeviceTier({ ...desktop, saveData: true })).toBe('low')
  })

  it('drops to low on 2 GB devices and 2-core devices', () => {
    expect(computeDeviceTier({ ...desktop, memoryGb: 2 })).toBe('low')
    expect(computeDeviceTier({ ...desktop, cores: 2 })).toBe('low')
  })

  it('caps touch-first phones at mid, so cursor effects never run on them', () => {
    expect(computeDeviceTier({ ...desktop, canHover: false })).toBe('mid')
  })

  it('gives modest desktops the mid tier', () => {
    expect(computeDeviceTier({ ...desktop, cores: 4 })).toBe('mid')
    expect(computeDeviceTier({ ...desktop, memoryGb: 4 })).toBe('mid')
  })

  it('keeps low above mid: a weak touch phone is low, not mid', () => {
    expect(computeDeviceTier({ ...desktop, canHover: false, memoryGb: 2 })).toBe('low')
  })
})
