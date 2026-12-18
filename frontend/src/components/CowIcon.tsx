import React from 'react'

interface CowIconProps {
  size?: number
  className?: string
  strokeWidth?: number
}

/** Cow face icon, drawn to match lucide-react's 24x24 outline style (lucide has no cow). */
export const CowIcon: React.FC<CowIconProps> = ({ size = 24, className, strokeWidth = 2 }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {/* horns */}
    <path d="M8.5 7.5C8 5.5 6.5 4 5 3.5" />
    <path d="M15.5 7.5C16 5.5 17.5 4 19 3.5" />
    {/* ears */}
    <path d="M7.7 9 3 8c0 2 1 3.5 3 4l1.8-.6" />
    <path d="M16.3 9 21 8c0 2-1 3.5-3 4l-1.8-.6" />
    {/* head */}
    <path d="M8.5 7.5h7c.8 3 .8 5.5-.4 8.5-.9.9-2.1 1.2-3.1 1.2s-2.2-.3-3.1-1.2C7.7 13 7.7 10.5 8.5 7.5Z" />
    {/* muzzle */}
    <path d="M9.2 15.5c-.9.9-1.2 2.2-.6 3.2.7 1.2 2 1.8 3.4 1.8s2.7-.6 3.4-1.8c.6-1 .3-2.3-.6-3.2" />
    {/* eyes + nostrils */}
    <path d="M10 11h.01" />
    <path d="M14 11h.01" />
    <path d="M10.6 18h.01" />
    <path d="M13.4 18h.01" />
  </svg>
)

export default CowIcon
