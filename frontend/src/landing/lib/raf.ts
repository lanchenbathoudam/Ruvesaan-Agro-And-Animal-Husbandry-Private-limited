/**
 * One shared requestAnimationFrame loop for every landing effect.
 * The loop only runs while something is subscribed and the tab is visible,
 * so an idle page costs nothing.
 */
export type FrameCallback = (time: number, delta: number) => void

const subscribers = new Set<FrameCallback>()
let frameId: number | null = null
let last = 0

const tick = (time: number) => {
  const delta = last ? time - last : 0
  last = time
  // Copy so a callback may unsubscribe itself while we iterate.
  for (const cb of [...subscribers]) cb(time, delta)
  frameId = subscribers.size > 0 ? requestAnimationFrame(tick) : null
  if (frameId === null) last = 0
}

const start = () => {
  if (frameId !== null || typeof requestAnimationFrame === 'undefined') return
  if (typeof document !== 'undefined' && document.hidden) return
  last = 0
  frameId = requestAnimationFrame(tick)
}

const stop = () => {
  if (frameId !== null) cancelAnimationFrame(frameId)
  frameId = null
  last = 0
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
    else if (subscribers.size > 0) start()
  })
}

/** Subscribe to the shared loop. Returns an unsubscribe function. */
export function subscribeFrame(cb: FrameCallback): () => void {
  subscribers.add(cb)
  start()
  return () => {
    subscribers.delete(cb)
    if (subscribers.size === 0) stop()
  }
}
