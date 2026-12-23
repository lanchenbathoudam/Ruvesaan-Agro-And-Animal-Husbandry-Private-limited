import { useI18n } from '../context/I18nContext'
import React, { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import { useScrollLock } from '../hooks/useScrollLock'

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  maxWidth?: string
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Safari (macOS and iOS) does not focus a button when it is clicked, so document.activeElement
// is just <body> when a dialog opens. Remember the last clicked control so focus can go back to it.
let lastTrigger: HTMLElement | null = null
if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    e => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('button, a[href], [role="button"], summary')
      if (el) lastTrigger = el
    },
    true,
  )
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
}) => {
  const { tx } = useI18n()
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  // Keep the latest onClose without re-running the focus effect on every render.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useScrollLock(isOpen)

  useEffect(() => {
    if (!isOpen) return
    const active = document.activeElement as HTMLElement | null
    const opener = active && active !== document.body ? active : lastTrigger
    // Focus the dialog itself (not the first field) so phones do not pop the keyboard open.
    dialogRef.current?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onCloseRef.current()
        return
      }
      if (e.key !== 'Tab' || !dialogRef.current) return
      const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        el => el.offsetParent !== null || el === document.activeElement,
      )
      if (items.length === 0) {
        e.preventDefault()
        dialogRef.current.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === dialogRef.current)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      // Give focus back to whatever opened the dialog.
      if (opener && document.contains(opener)) opener.focus()
    }
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      {/* Optical Glass Modal Window */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative z-10 w-full ${maxWidth} sheet-mobile max-h-[92dvh] overflow-y-auto overscroll-contain glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[max(1.25rem,var(--sab))] shadow-2xl border border-white/60 dark:border-white/10 animate-in fade-in zoom-in-95 duration-200 focus:outline-none`}
      >
        <div className="flex items-center justify-between pb-4 mb-4 border-b border-black/5 dark:border-white/10">
          <h3 id={titleId} className="text-lg font-bold text-neutral-900 dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx("Close")}
            className="w-11 h-11 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export default Modal
