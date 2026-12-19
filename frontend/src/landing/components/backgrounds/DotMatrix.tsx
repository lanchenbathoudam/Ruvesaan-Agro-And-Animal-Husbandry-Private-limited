import React from 'react'
import { cn } from '../../lib/cn'
import './backgrounds.css'

export interface DotMatrixProps {
  className?: string
  /** Distance between dot centres in px. */
  gap?: number
  /** Dot radius in px. */
  size?: number
  /** Fade the pattern out towards the edges. */
  fade?: boolean
}

/** Static dotted grid in the text colour at low opacity. Pure CSS, no animation. */
export const DotMatrix: React.FC<DotMatrixProps> = ({ className, gap = 24, size = 1.5, fade = true }) => (
  <div
    aria-hidden="true"
    data-fade={fade}
    className={cn('rv-bg-layer rv-dots', className)}
    style={{ '--rv-dot-gap': `${gap}px`, '--rv-dot-size': `${size}px` } as React.CSSProperties}
  />
)

export default DotMatrix
