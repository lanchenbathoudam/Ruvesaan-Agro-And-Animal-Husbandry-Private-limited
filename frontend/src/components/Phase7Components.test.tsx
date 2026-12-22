import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryStateError } from './QueryStateError'
import { ConfirmDialog } from './ConfirmDialog'

describe('QueryStateError', () => {
  it('renders alert message and calls retry handler', () => {
    const onRetry = vi.fn()
    render(<QueryStateError title="Load failed" message="Server unavailable" onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Server unavailable')
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})

describe('ConfirmDialog', () => {
  it('renders accessible dialog and invokes confirm/cancel', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(
      <ConfirmDialog
        isOpen
        title="Delete Expense"
        message="Are you sure?"
        confirmLabel="Delete"
        destructive
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    )
    expect(screen.getByRole('dialog')).toHaveTextContent('Are you sure?')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})
