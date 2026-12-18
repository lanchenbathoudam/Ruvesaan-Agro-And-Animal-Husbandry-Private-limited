import React, { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'

/** Phase 4.3: tells the user plainly when the phone has lost its connection. */
export const OfflineBanner: React.FC = () => {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  if (online) return null
  return (
    <div
      role="status"
      className="flex items-center gap-2 px-4 pl-[max(1rem,var(--sal))] pr-[max(1rem,var(--sar))] py-2 bg-amber-100 text-amber-900 text-xs font-semibold border-b border-amber-300"
    >
      <WifiOff size={14} aria-hidden="true" />
      <span>No internet connection. Saving is paused until you are back online.</span>
    </div>
  )
}

export default OfflineBanner
