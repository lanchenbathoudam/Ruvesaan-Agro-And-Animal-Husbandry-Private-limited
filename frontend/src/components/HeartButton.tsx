import React, { useCallback, useEffect, useState } from 'react'
import { Heart } from 'lucide-react'

const storageKey = (ns: string) => `rv:fav:${ns}`

function read(ns: string): string[] {
  try {
    const raw = localStorage.getItem(storageKey(ns))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

/** Remembers favourites per list (e.g. "products") in localStorage. */
// eslint-disable-next-line react-refresh/only-export-components
export function useFavourites(ns: string) {
  const [ids, setIds] = useState<string[]>(() => read(ns))

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey(ns)) setIds(read(ns))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [ns])

  const toggle = useCallback(
    (id: string | number) => {
      setIds(prev => {
        const key = String(id)
        const next = prev.includes(key) ? prev.filter(x => x !== key) : [...prev, key]
        try {
          localStorage.setItem(storageKey(ns), JSON.stringify(next))
        } catch {
          /* storage unavailable: still works for this session */
        }
        return next
      })
    },
    [ns],
  )

  const has = useCallback((id: string | number) => ids.includes(String(id)), [ids])
  return { has, toggle, count: ids.length }
}

interface HeartButtonProps {
  active: boolean
  onToggle: () => void
  label: string
  size?: number
  className?: string
}

/** Heart that fills from the bottom up when switched on. */
export const HeartButton: React.FC<HeartButtonProps> = ({ active, onToggle, label, size = 18, className = '' }) => {
  const [pop, setPop] = useState(false)

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? `Remove ${label} from favourites` : `Add ${label} to favourites`}
      onClick={() => {
        setPop(true)
        onToggle()
      }}
      onAnimationEnd={() => setPop(false)}
      className={`heart-btn inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 ${className}`}
    >
      <span className={`heart-wrap ${pop && active ? 'heart-pop' : ''}`} style={{ width: size, height: size }}>
        <Heart size={size} className="heart-outline" />
        <Heart size={size} fill="currentColor" className="heart-fill" />
      </span>
    </button>
  )
}

export default HeartButton
