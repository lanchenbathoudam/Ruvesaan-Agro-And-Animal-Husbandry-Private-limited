import React from 'react'
import { useDeviceTier, readDeviceSignals } from '../landing/hooks/useDeviceTier'
import { useReducedMotion } from '../landing/hooks/useReducedMotion'
import { Aurora, DotMatrix, Grain } from '../landing/components/backgrounds'
import { CursorGlow, GlassCard, SpotlightCard, TiltCard } from '../landing/components/cards'
import { CountUp, ScrollReveal, SplitText } from '../landing/components/text'
import { Marquee, ScrollProgress } from '../landing/components/visuals'
import type { DeviceTier } from '../landing/hooks/useDeviceTier'

const TIERS: DeviceTier[] = ['high', 'mid', 'low']

const Demo: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <figure className="m-0">
    <div className="relative h-56 overflow-hidden rounded-3xl border border-black/10 dark:border-white/10">{children}</div>
    <figcaption className="mt-2 text-sm font-semibold text-rv-ink">{title}</figcaption>
  </figure>
)

const TOKENS = [
  'green', 'green-deep', 'green-bright', 'gold', 'gold-deep', 'gold-light', 'gold-text',
  'ink', 'ink-soft', 'bg', 'bg-alt', 'cream',
]

/**
 * Dev-only gallery (route is not registered in production builds).
 * Each Phase 2 step adds its demos here.
 */
export const LabPage: React.FC = () => {
  const tier = useDeviceTier()
  const reduced = useReducedMotion()
  const signals = readDeviceSignals()
  const [replay, setReplay] = React.useState(0)

  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <ScrollProgress />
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

      <h2 className="rv-display mt-10 text-2xl text-rv-ink">Backgrounds (2.1)</h2>
      <div className="mt-3 grid gap-6 sm:grid-cols-3">
        {TIERS.map(t => (
          <Demo key={t} title={`Aurora, ${t} tier`}>
            <Aurora tier={t} />
          </Demo>
        ))}
        <Demo title="Dot matrix, faded edges">
          <DotMatrix />
        </Demo>
        <Demo title="Dot matrix, 16 px, no fade">
          <DotMatrix gap={16} size={1} fade={false} />
        </Demo>
        <Demo title="Aurora + dots + grain">
          <Aurora />
          <DotMatrix />
          <Grain />
        </Demo>
      </div>

      <h2 className="rv-display mt-10 text-2xl text-rv-ink">Scroll reveal and text (2.2)</h2>
      <p className="mt-2 text-sm text-rv-ink-soft">The bar at the very top of the window is ScrollProgress.</p>
      <button
        type="button"
        onClick={() => setReplay(n => n + 1)}
        className="mt-3 inline-flex h-10 items-center rounded-full bg-rv-green px-5 text-sm font-semibold text-rv-on-green hover:brightness-110 cursor-pointer"
      >
        Replay headline
      </button>
      <SplitText key={replay} as="h3" text="Pure. Fresh. Natural. Straight from our farm." className="rv-display mt-4 text-4xl text-rv-ink" />
      <div className="h-[60vh]" aria-hidden="true" />
      <p className="text-sm text-rv-ink-soft">Keep scrolling: each card reveals once as it enters the window.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {(['fadeUp', 'fadeIn', 'scaleIn'] as const).map((v, i) => (
          <ScrollReveal key={v} variant={v} delay={i * 0.1}>
            <div className="glass rounded-3xl p-6 text-rv-ink">
              <p className="font-semibold">{v}</p>
              <p className="mt-1 text-sm text-rv-ink-soft">Delay {(i * 0.1).toFixed(1)} s</p>
            </div>
          </ScrollReveal>
        ))}
      </div>

      <h2 className="rv-display mt-10 text-2xl text-rv-ink">Counters and marquee (2.3)</h2>
      <p className="mt-2 text-sm text-rv-ink-soft">Demo values only. Real numbers come from the content folder.</p>
      <button
        type="button"
        onClick={() => setReplay(n => n + 1)}
        className="mt-3 inline-flex h-10 items-center rounded-full bg-rv-green px-5 text-sm font-semibold text-rv-on-green hover:brightness-110 cursor-pointer"
      >
        Replay counters
      </button>
      <dl key={replay} className="mt-4 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Whole number', node: <CountUp value={125000} /> },
          { label: 'One decimal, suffix', node: <CountUp value={48.5} decimals={1} suffix=" L" /> },
          { label: 'Prefix, slower', node: <CountUp value={12} prefix="+" duration={3} /> },
        ].map(c => (
          <div key={c.label} className="glass rounded-3xl p-6">
            <dd className="rv-display text-4xl text-rv-ink">{c.node}</dd>
            <dt className="mt-1 text-sm text-rv-ink-soft">{c.label}</dt>
          </div>
        ))}
      </dl>
      <div className="mt-8 space-y-4">
        <Marquee
          label="Demo partners, left"
          items={Array.from({ length: 8 }, (_, i) => (
            <span key={i} className="glass inline-flex h-12 items-center whitespace-nowrap rounded-full px-6 text-sm font-semibold text-rv-ink">
              Partner name {i + 1}
            </span>
          ))}
        />
        <Marquee
          label="Demo partners, right"
          direction="right"
          duration={40}
          items={Array.from({ length: 8 }, (_, i) => (
            <span key={i} className="inline-flex h-12 items-center whitespace-nowrap rounded-full border border-rv-gold/60 px-6 text-sm font-semibold text-rv-ink">
              Buyer {i + 1}
            </span>
          ))}
        />
      </div>

      <h2 className="rv-display mt-10 text-2xl text-rv-ink">Cards and cursor glow (2.4)</h2>
      <p className="mt-2 text-sm text-rv-ink-soft">Glass cards by tier. Mid has a lighter blur; low has none.</p>
      <div className="relative mt-4 overflow-hidden rounded-3xl">
        <Aurora />
        <div className="relative grid gap-4 p-6 sm:grid-cols-3">
          {TIERS.map(t => (
            <GlassCard key={t} tier={t}>
              <p className="font-semibold text-rv-ink">GlassCard, {t}</p>
              <p className="mt-1 text-sm text-rv-ink-soft">{t === 'low' ? 'No backdrop blur.' : t === 'mid' ? 'Lighter blur.' : 'Full glass.'}</p>
            </GlassCard>
          ))}
        </div>
      </div>
      <p className="mt-6 text-sm text-rv-ink-soft">Move the mouse over these two. Touch devices get plain glass.</p>
      <div className="relative mt-3 overflow-hidden rounded-3xl">
        <Aurora />
        <CursorGlow />
        <div className="relative grid gap-6 p-8 sm:grid-cols-2">
          <SpotlightCard tier="high">
            <p className="font-semibold text-rv-ink">SpotlightCard</p>
            <p className="mt-1 text-sm text-rv-ink-soft">A gold glow follows the pointer. The green light behind is CursorGlow.</p>
          </SpotlightCard>
          <TiltCard tier="high">
            <p className="font-semibold text-rv-ink">TiltCard</p>
            <p className="mt-1 text-sm text-rv-ink-soft">Leans towards the mouse, at most 8 degrees.</p>
          </TiltCard>
        </div>
      </div>
    </div>
  )
}

export default LabPage
