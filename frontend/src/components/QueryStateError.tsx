import React from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'

interface QueryStateErrorProps {
  title?: string
  message: string
  onRetry?: () => void
  retryLabel?: string
}

export const QueryStateError: React.FC<QueryStateErrorProps> = ({
  title = 'Could not load data',
  message,
  onRetry,
  retryLabel = 'Try again',
}) => {
  return (
    <div
      role="alert"
      className="glass rounded-3xl p-6 text-center space-y-3 border border-rose-500/30 bg-rose-500/5"
    >
      <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
        <AlertTriangle size={20} />
      </div>
      <div className="space-y-1">
        <h3 className="text-sm font-bold text-neutral-900 dark:text-white">{title}</h3>
        <p className="text-xs text-neutral-600 dark:text-neutral-300 max-w-md mx-auto">{message}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          <RefreshCw size={13} />
          <span>{retryLabel}</span>
        </button>
      )}
    </div>
  )
}

export default QueryStateError
