import React from 'react'

/** Loading placeholder with a light sweep ("shimmer") instead of a plain pulse. */
export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div aria-hidden="true" className={`shimmer ${className}`} />
)

export default Skeleton
