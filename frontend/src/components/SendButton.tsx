import React from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Loader2 } from 'lucide-react'

export type SendStatus = 'idle' | 'sending' | 'sent'

interface SendButtonProps {
  status: SendStatus
  label: string
  sendingLabel?: string
  sentLabel?: string
}

const btnCls =
  'group relative inline-flex h-[3.2rem] w-full cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[#7dd3fc]/70 ' +
  'bg-[linear-gradient(180deg,rgba(255,255,255,0.30)_0%,rgba(255,255,255,0.05)_45%,rgba(0,0,0,0.10)_100%),linear-gradient(90deg,#075985_0%,#0284c7_50%,#075985_100%)] ' +
  'text-[15px] font-semibold text-white shadow-[0_0_20px_rgba(56,189,248,0.5),inset_0_1.5px_1px_rgba(255,255,255,0.5),inset_0_-3px_8px_rgba(0,30,50,0.4)] ' +
  'transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60'

const swap = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.18 },
}

/** Submit button that goes Send → Sending… → Sent with a drawn tick. */
export const SendButton: React.FC<SendButtonProps> = ({ status, label, sendingLabel = 'Sending…', sentLabel = 'Sent' }) => (
  <button
    type="submit"
    disabled={status === 'sending'}
    aria-live="polite"
    className={`${btnCls} ${status === 'sent' ? 'pointer-events-none' : ''}`}
  >
    <AnimatePresence mode="wait" initial={false}>
      {status === 'idle' && (
        <motion.span key="idle" {...swap} className="inline-flex items-center gap-2">
          {label}
          <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
        </motion.span>
      )}
      {status === 'sending' && (
        <motion.span key="sending" {...swap} className="inline-flex items-center gap-2">
          <Loader2 size={18} className="animate-spin" />
          {sendingLabel}
        </motion.span>
      )}
      {status === 'sent' && (
        <motion.span key="sent" {...swap} className="inline-flex items-center gap-2">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.1 }} />
          </svg>
          {sentLabel}
        </motion.span>
      )}
    </AnimatePresence>
  </button>
)

export default SendButton
