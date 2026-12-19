import { useCallback, useEffect, useRef, useState } from 'react'

interface Options {
  /** Stop observing after the first time the element is visible (reveal animations). */
  once?: boolean
  rootMargin?: string
  threshold?: number
}

/**
 * Tells you whether an element is on screen. Use it to pause canvas / WebGL / rAF
 * work when it scrolls away.
 *
 *   const [ref, inView] = useInView<HTMLDivElement>()
 */
export function useInView<T extends Element = HTMLElement>({
  once = false,
  rootMargin = '0px',
  threshold = 0,
}: Options = {}): [(node: T | null) => void, boolean] {
  const [inView, setInView] = useState(false)
  const observer = useRef<IntersectionObserver | null>(null)

  useEffect(() => () => observer.current?.disconnect(), [])

  const ref = useCallback(
    (node: T | null) => {
      observer.current?.disconnect()
      observer.current = null
      if (!node) return
      if (typeof IntersectionObserver === 'undefined') {
        setInView(true) // no observer support: show the content
        return
      }
      observer.current = new IntersectionObserver(
        entries => {
          const visible = entries.some(e => e.isIntersecting)
          setInView(visible)
          if (visible && once) observer.current?.disconnect()
        },
        { rootMargin, threshold },
      )
      observer.current.observe(node)
    },
    [once, rootMargin, threshold],
  )

  return [ref, inView]
}
