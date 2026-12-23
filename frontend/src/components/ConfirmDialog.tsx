import React from 'react'
import Modal from './Modal'
import HoldButton from './HoldButton'

interface ConfirmDialogProps {
  isOpen: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  isPending?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  isPending = false,
  onConfirm,
  onCancel,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onCancel} title={title} maxWidth="max-w-sm">
      <div className="space-y-5 text-xs">
        <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="px-4 py-2 rounded-xl glass text-neutral-700 dark:text-neutral-200 font-semibold cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          {destructive ? (
            <HoldButton onConfirm={onConfirm} disabled={isPending} className="px-4 py-2 rounded-xl text-white font-semibold cursor-pointer disabled:opacity-50 bg-rose-600">
              {isPending ? 'Working…' : confirmLabel}
            </HoldButton>
          ) : (
            <button type="button" onClick={onConfirm} disabled={isPending} className="px-4 py-2 rounded-xl text-white font-semibold cursor-pointer disabled:opacity-50 bg-emerald-700 hover:bg-emerald-800">
              {isPending ? 'Working…' : confirmLabel}
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}

export default ConfirmDialog
