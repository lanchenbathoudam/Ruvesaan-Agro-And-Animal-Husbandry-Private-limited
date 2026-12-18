import { useEffect } from 'react'

// One shared lock for the whole app. The drawer and every modal call this hook;
// the page unlocks only when the LAST lock is released, so a modal opened over
// the drawer can never unlock the page early. Inactive callers never touch the DOM.
let activeLocks = 0
let savedOverflow = ''

export function lockScroll(): () => void {
  if (activeLocks === 0) {
    savedOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  activeLocks += 1
  let released = false
  return () => {
    if (released) return
    released = true
    activeLocks -= 1
    if (activeLocks === 0) document.body.style.overflow = savedOverflow
  }
}

export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return
    return lockScroll()
  }, [active])
}

/** Test helper: how many locks are currently held. */
export const __activeLockCount = () => activeLocks
