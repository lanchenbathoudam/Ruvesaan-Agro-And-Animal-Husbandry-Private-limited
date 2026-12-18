import { describe, it, expect, afterEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useScrollLock, __activeLockCount } from './useScrollLock'

afterEach(() => {
  document.body.style.overflow = ''
})

describe('useScrollLock', () => {
  it('locks while active and restores when released', () => {
    const { rerender } = renderHook(({ on }) => useScrollLock(on), { initialProps: { on: true } })
    expect(document.body.style.overflow).toBe('hidden')
    rerender({ on: false })
    expect(document.body.style.overflow).toBe('')
  })

  it('a closed modal never touches body.overflow', () => {
    document.body.style.overflow = 'scroll'
    renderHook(() => useScrollLock(false))
    expect(document.body.style.overflow).toBe('scroll')
  })

  it('stays locked until the LAST lock is released (modal over drawer)', () => {
    const drawer = renderHook(() => useScrollLock(true))
    const modal = renderHook(() => useScrollLock(true))
    expect(__activeLockCount()).toBe(2)
    modal.unmount()
    expect(document.body.style.overflow).toBe('hidden') // drawer still open
    drawer.unmount()
    expect(document.body.style.overflow).toBe('')
    expect(__activeLockCount()).toBe(0)
  })

  it('restores the original overflow value, not an empty string', () => {
    document.body.style.overflow = 'auto'
    const h = renderHook(() => useScrollLock(true))
    expect(document.body.style.overflow).toBe('hidden')
    h.unmount()
    expect(document.body.style.overflow).toBe('auto')
  })
})
