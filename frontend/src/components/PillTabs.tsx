import React, { useId } from 'react'
import { motion } from 'motion/react'
import { LucideIcon } from 'lucide-react'

export interface TabItem {
  key: string
  label: string
  icon?: LucideIcon
  count?: number
}

interface PillTabsProps {
  tabs: TabItem[]
  active: string
  onChange: (key: string) => void
  size?: 'sm' | 'md'
}

export const PillTabs: React.FC<PillTabsProps> = ({
  tabs,
  active,
  onChange,
  size = 'md',
}) => {
  const id = useId()
  return (
    <div className="glass flex max-w-full items-center gap-1.5 rounded-[26px] p-1.5 overflow-x-auto no-scrollbar sm:inline-flex sm:flex-wrap">
      {tabs.map((tab) => {
        const Icon = tab.icon
        const isActive = active === tab.key
        return (
          <button
            key={tab.key}
            onClick={() => onChange(tab.key)}
            className={`relative shrink-0 whitespace-nowrap font-medium cursor-pointer ${
              size === 'sm' ? 'px-3 py-1.5 text-xs rounded-full' : 'px-4 py-2 text-sm rounded-full'
            } ${
              isActive
                ? 'text-white font-semibold'
                : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={`pill-${id}`}
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-emerald-600 shadow-md shadow-emerald-600/30"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              {Icon && <Icon size={size === 'sm' ? 14 : 16} />}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className={`text-micro font-bold px-1.5 py-0.2 rounded-full ${
                  isActive ? 'bg-white/20 text-white' : 'bg-black/10 dark:bg-white/15 text-neutral-600 dark:text-neutral-300'
                }`}>
                  {tab.count}
                </span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export default PillTabs
