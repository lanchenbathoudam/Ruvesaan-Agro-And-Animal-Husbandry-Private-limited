import React from 'react'
import { cn } from '../../lib/cn'
import './backgrounds.css'

export interface GrainProps {
  className?: string
  /** 0 to 1. The default is barely visible; it only breaks up gradient banding. */
  opacity?: number
}

// Rasterised once by the browser, then reused as a plain tiled image: no per-frame cost.
const NOISE = encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'>" +
    "<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='2' stitchTiles='stitch'/>" +
    "<feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.9 0'/></filter>" +
    "<rect width='100%' height='100%' filter='url(#n)'/></svg>",
)

/** Fine film grain overlay. Static, so it is safe on every tier. */
export const Grain: React.FC<GrainProps> = ({ className, opacity }) => (
  <div
    aria-hidden="true"
    className={cn('rv-bg-layer rv-grain', className)}
    style={{
      backgroundImage: `url("data:image/svg+xml,${NOISE}")`,
      ...(opacity !== undefined ? ({ '--rv-grain-opacity': opacity } as React.CSSProperties) : null),
    }}
  />
)

export default Grain
