/** Small glowing dot that flies from a button to the basket target, then bumps the target. */
export function flyToBasket(from: HTMLElement, onDone: () => void, targetSelector = '[data-basket-target]') {
  const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const inView = (r: DOMRect) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight
  const target = Array.from(document.querySelectorAll<HTMLElement>(targetSelector)).find(el => inView(el.getBoundingClientRect()))

  if (reduced || !target || typeof from.animate !== 'function') {
    onDone()
    return
  }

  const a = from.getBoundingClientRect()
  const b = target.getBoundingClientRect()
  const dx = b.left + b.width / 2 - (a.left + a.width / 2)
  const dy = b.top + b.height / 2 - (a.top + a.height / 2)

  const dot = document.createElement('div')
  dot.setAttribute('aria-hidden', 'true')
  Object.assign(dot.style, {
    position: 'fixed',
    left: `${a.left + a.width / 2 - 9}px`,
    top: `${a.top + a.height / 2 - 9}px`,
    width: '18px',
    height: '18px',
    borderRadius: '50%',
    background: 'radial-gradient(circle at 30% 30%, #b8ff8a, #1f9a2b)',
    boxShadow: '0 0 14px rgba(91,224,74,0.9)',
    pointerEvents: 'none',
    zIndex: '9999',
  })
  document.body.appendChild(dot)

  const anim = dot.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 70}px) scale(1.15)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.35)`, opacity: 0.5 },
    ],
    { duration: 520, easing: 'cubic-bezier(.4,0,.2,1)' },
  )

  anim.onfinish = () => {
    dot.remove()
    target.animate?.([{ scale: '1' }, { scale: '1.12' }, { scale: '1' }], { duration: 320, easing: 'ease-out' })
    onDone()
  }
}
