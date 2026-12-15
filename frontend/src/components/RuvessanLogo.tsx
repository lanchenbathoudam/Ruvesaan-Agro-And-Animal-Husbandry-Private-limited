import React from 'react'

/** Ruvessan "R" mark: green leaf-R with a golden growth arrow (inline SVG, scales to any size). */
export const RuvessanLogo: React.FC<{ size?: number; className?: string }> = ({ size = 200, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 200 200"
    className={className}
    role="img"
    aria-label="Ruvessan logo"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <linearGradient id="rvGreen" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#2f9e2f" />
        <stop offset="1" stopColor="#0f5f12" />
      </linearGradient>
      <linearGradient id="rvGold" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stopColor="#c99a10" />
        <stop offset="0.6" stopColor="#f2cf3a" />
        <stop offset="1" stopColor="#fff2a0" />
      </linearGradient>
      <linearGradient id="rvLeaf" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f2cf3a" />
        <stop offset="0.5" stopColor="#6cbf2a" />
        <stop offset="1" stopColor="#1b7a1b" />
      </linearGradient>
      <filter id="rvGlow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#1b7a1b" floodOpacity="0.35" />
      </filter>
    </defs>
    <g filter="url(#rvGlow)">
      <path
        fillRule="evenodd"
        fill="url(#rvGreen)"
        d="M46 36 L104 36 C142 36 158 60 146 84 C139 97 126 104 108 106 L76 106 L76 172 L46 172 Z M76 60 L76 84 L100 84 C113 84 120 79 120 72 C120 65 112 60 100 60 Z"
      />
      <path fill="url(#rvGold)" d="M90 108 C112 112 130 140 154 172 L120 172 C108 152 98 134 80 122 Z" />
      <path fill="url(#rvLeaf)" d="M58 156 C46 124 68 98 100 92 C98 122 84 148 58 156 Z" />
      <path
        d="M66 162 C98 152 138 114 162 62"
        fill="none"
        stroke="url(#rvGold)"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path fill="url(#rvGold)" d="M178 30 L148 42 L168 66 Z" />
    </g>
  </svg>
)

export default RuvessanLogo
