import React from 'react'

/** Small seeded generator so the scene is identical on every render. */
function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const HORIZON = 640
const VANISH_X = 760

const TREE_GREENS = ['#3d5a1e', '#4a6b22', '#335019', '#56762a', '#2b4516']
const trees = (() => {
  const r = rng(7)
  const out: { x: number; y: number; r: number; c: string }[] = []
  for (let x = -20; x < 1650; x += 9 + r() * 12) {
    // Taller near the sun-side hills, a gap where the barn stands.
    if (x > 1140 && x < 1450) continue
    const big = x < 520 ? 1.35 : 1
    out.push({ x, y: HORIZON - 4 - r() * 20 * big, r: (9 + r() * 16) * big, c: TREE_GREENS[Math.floor(r() * TREE_GREENS.length)] })
  }
  return out
})()

const rows = Array.from({ length: 29 }, (_, i) => -1500 + i * 150)

const plants = (() => {
  const r = rng(21)
  const out: { x: number; y: number; rx: number; ry: number; rot: number; c: string }[] = []
  const shades = ['#9ed23f', '#6fb02a', '#4f9420', '#3a7a18', '#87c233']
  for (let i = 0; i < 420; i++) {
    const depth = Math.pow(r(), 1.7) // more plants near the horizon, bigger ones close up
    const y = HORIZON + 6 + (1 - depth) * (900 - HORIZON)
    const scale = 0.25 + (y - HORIZON) / (900 - HORIZON) * 1.6
    out.push({
      x: r() * 1700 - 50,
      y,
      rx: 6 * scale,
      ry: 2 * scale,
      rot: -100 + r() * 40,
      c: shades[Math.floor(r() * shades.length)],
    })
  }
  return out.sort((a, b) => a.y - b.y)
})()

const Leaf: React.FC<{ x: number; y: number; rot: number; s: number; id: string }> = ({ x, y, rot, s, id }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <path d="M0 0 C 40 -70 150 -80 240 -20 C 170 50 60 70 0 0 Z" fill={`url(#${id})`} />
    <path d="M6 -2 C 70 -20 150 -26 232 -20" fill="none" stroke="#d9f08a" strokeOpacity=".55" strokeWidth="3" />
  </g>
)

/** The sunrise field behind the home page: sky, hills, barn and crop rows. */
export const FieldScene: React.FC = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 1600 900"
    preserveAspectRatio="xMidYMax slice"
    className="pointer-events-none absolute inset-0 h-full w-full"
  >
    <defs>
      <linearGradient id="fs-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#456a78" />
        <stop offset=".3" stopColor="#7f9a95" />
        <stop offset=".52" stopColor="#efc68c" />
        <stop offset=".72" stopColor="#fbe6ae" />
      </linearGradient>
      <radialGradient id="fs-sun" cx="300" cy="545" r="520" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#fff3b8" stopOpacity="1" />
        <stop offset=".18" stopColor="#ffd77a" stopOpacity=".85" />
        <stop offset=".55" stopColor="#ffb85a" stopOpacity=".28" />
        <stop offset="1" stopColor="#ffb85a" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="fs-field" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#92bf4a" />
        <stop offset=".35" stopColor="#4f8f1f" />
        <stop offset="1" stopColor="#173f0b" />
      </linearGradient>
      <linearGradient id="fs-leaf" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#8fcf3a" />
        <stop offset="1" stopColor="#1f6a14" />
      </linearGradient>
      <linearGradient id="fs-leaf-dark" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#5fae2a" />
        <stop offset="1" stopColor="#0f4510" />
      </linearGradient>
      <linearGradient id="fs-top" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#12323a" stopOpacity=".45" />
        <stop offset="1" stopColor="#12323a" stopOpacity="0" />
      </linearGradient>
      <filter id="fs-soft" x="-20%" y="-50%" width="140%" height="200%">
        <feGaussianBlur stdDeviation="14" />
      </filter>
    </defs>

    {/* Sky */}
    <rect width="1600" height="900" fill="url(#fs-sky)" />
    <rect width="1600" height="900" fill="url(#fs-sun)" />
    <circle cx="300" cy="548" r="26" fill="#fffbe0" />
    <g fill="#ffe9c2" opacity=".55" filter="url(#fs-soft)">
      <ellipse cx="1200" cy="250" rx="190" ry="26" />
      <ellipse cx="1420" cy="215" rx="150" ry="20" />
      <ellipse cx="880" cy="140" rx="170" ry="18" />
      <ellipse cx="120" cy="430" rx="230" ry="24" />
    </g>
    <rect width="1600" height="260" fill="url(#fs-top)" />

    {/* Hills */}
    <path d="M0 640 L0 575 C120 540 240 560 340 585 C470 610 560 600 700 622 L760 640 Z" fill="#b99458" opacity=".85" />
    <path d="M300 640 C480 585 640 590 820 620 C980 600 1120 610 1300 640 Z" fill="#a78a55" opacity=".6" />
    <path d="M0 640 L0 612 C160 596 300 606 440 624 L520 640 Z" fill="#6c7a34" />

    {/* Tree line */}
    <g>
      {trees.map((t, i) => (
        <circle key={i} cx={t.x} cy={t.y} r={t.r} fill={t.c} />
      ))}
    </g>

    {/* Barn */}
    <g transform="translate(-170 0)">
      <rect x="1360" y="600" width="250" height="58" fill="#2a2a24" />
      <rect x="1384" y="604" width="6" height="56" fill="#6a5a45" />
      <rect x="1450" y="604" width="6" height="56" fill="#6a5a45" />
      <rect x="1520" y="604" width="6" height="56" fill="#6a5a45" />
      <rect x="1388" y="640" width="210" height="20" fill="#8b7a5c" opacity=".7" />
      <polygon points="1332,606 1500,548 1620,572 1620,590 1500,570 1340,622" fill="#a7adb0" />
      <polygon points="1340,622 1500,570 1620,590 1620,598 1500,578 1342,630" fill="#5c6366" />
    </g>

    {/* Field */}
    <rect x="0" y={HORIZON} width="1600" height={900 - HORIZON} fill="url(#fs-field)" />
    <g stroke="#1d4a0e" strokeOpacity=".4" strokeWidth="2">
      {rows.map(x => (
        <line key={x} x1={VANISH_X} y1={HORIZON} x2={x} y2="900" />
      ))}
    </g>
    <g>
      {plants.map((p, i) => (
        <ellipse key={i} cx={p.x} cy={p.y} rx={p.rx} ry={p.ry} fill={p.c} transform={`rotate(${p.rot} ${p.x} ${p.y})`} opacity=".92" />
      ))}
    </g>

    {/* Leaves in the foreground and corners */}
    <Leaf x={-30} y={905} rot={-62} s={1.25} id="fs-leaf-dark" />
    <Leaf x={20} y={915} rot={-28} s={1.05} id="fs-leaf" />
    <Leaf x={150} y={930} rot={-78} s={.9} id="fs-leaf-dark" />
    <Leaf x={1440} y={935} rot={-100} s={.8} id="fs-leaf" />
    <Leaf x={-20} y={150} rot={52} s={.62} id="fs-leaf-dark" />
    <Leaf x={1600} y={290} rot={200} s={.22} id="fs-leaf" />
  </svg>
)

export default FieldScene
