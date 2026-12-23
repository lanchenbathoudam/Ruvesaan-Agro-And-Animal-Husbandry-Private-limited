import React from 'react'

/** Loading placeholder with a light sweep ("shimmer") instead of a plain pulse. */
export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div aria-hidden="true" className={`shimmer ${className}`} />
)

export default Skeleton

/** A few shimmering lines that stand in for a list or panel. */
export const SkeletonRows: React.FC<{ rows?: number; label?: string }> = ({ rows = 3, label = 'Loading…' }) => (
  <div role="status" aria-label={label} className="w-full space-y-2 p-2">
    {Array.from({ length: rows }, (_, i) => (
      <Skeleton key={i} className="h-8 w-full rounded-lg" />
    ))}
  </div>
)

/** Stand-in for a whole page: heading, summary cards and a list. */
export const PageSkeleton: React.FC = () => (
  <div role="status" aria-label="Loading…" className="w-full space-y-4">
    <Skeleton className="h-8 w-56 rounded-xl" />
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {[1, 2, 3].map(n => <Skeleton key={n} className="glass h-32 rounded-3xl" />)}
    </div>
    <Skeleton className="glass h-64 rounded-3xl" />
  </div>
)
