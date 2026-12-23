import React, { useEffect, useRef, useState } from 'react'

const HOLD_MS = 900

/** Press and hold to confirm. Keyboard and screen-reader activation confirms at once. */
export const HoldButton: React.FC<{ onConfirm: () => void; disabled?: boolean; className?: string; children: React.ReactNode }> = ({
  onConfirm, disabled, className = '', children,
}) => {
  const [holding, setHolding] = useState(false)
  const timer = useRef(0)
  const stop = () => { window.clearTimeout(timer.current); setHolding(false) }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <button
      type="button"
      disabled={disabled}
      title="Press and hold"
      className={`hold-btn ${holding ? 'is-holding' : ''} ${className}`}
      onPointerDown={e => {
        if (e.button !== 0) return
        setHolding(true)
        timer.current = window.setTimeout(() => { setHolding(false); onConfirm() }, HOLD_MS)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={e => e.preventDefault()}
      onClick={e => { if (e.detail === 0) onConfirm() }}
    >
      <span className="relative">{children}</span>
    </button>
  )
}

export default HoldButton
