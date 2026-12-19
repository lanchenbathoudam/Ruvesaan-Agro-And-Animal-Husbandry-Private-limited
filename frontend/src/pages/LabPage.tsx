import React from 'react'
import { useDeviceTier, readDeviceSignals } from '../landing/hooks/useDeviceTier'
import { useReducedMotion } from '../landing/hooks/useReducedMotion'

const TOKENS = [
  'green', 'green-deep', 'green-bright', 'gold', 'gold-deep', 'gold-light', 'gold-text',
  'ink', 'ink-soft', 'bg', 'bg-alt', 'cream',
]

/**
 * Dev-only gallery (route is not registered in production builds).
 * Phase 2 adds one demo per component here.
 */
export const LabPage: React.FC = () => {
  const tier = useDeviceTier()
  const reduced = useReducedMotion()
  const signals = readDeviceSignals()

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="rv-display text-4xl text-rv-ink">Lab</h1>
      <p className="mt-2 text-rv-ink-soft">Development gallery for landing components. Not part of the production build.</p>

      <h2 className="rv-display mt-10 text-2xl text-rv-ink">Device capability</h2>
      <dl className="mt-3 grid max-w-md grid-cols-2 gap-x-6 gap-y-1 text-sm text-rv-ink">
        <dt className="font-semibold">Tier</dt><dd data-testid="tier">{tier}</dd>
        <dt className="font-semibold">Reduced motion</dt><dd>{String(reduced)}</dd>
        <dt className="font-semibold">Can hover</dt><dd>{String(signals.canHover)}</dd>
        <dt className="font-semibold">CPU cores</dt><dd>{signals.cores ?? 'unknown'}</dd>
        <dt className="font-semibold">Memory (GB)</dt><dd>{signals.memoryGb ?? 'unknown'}</dd>
        <dt className="font-semibold">Save-Data</dt><dd>{String(signals.saveData)}</dd>
      </dl>

      <h2 className="rv-display mt-10 text-2xl text-rv-ink">Brand tokens</h2>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TOKENS.map(name => (
          <li key={name} className="glass rounded-2xl p-3">
            <div
              className="h-12 rounded-xl border border-black/10 dark:border-white/10"
              style={{ background: `var(--rv-${name})` }}
            />
            <p className="mt-2 text-xs font-semibold text-rv-ink">--rv-{name}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default LabPage
