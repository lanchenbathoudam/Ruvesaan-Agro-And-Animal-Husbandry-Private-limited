import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearQueuedMilkEntries,
  enqueueMilkEntry,
  flushMilkQueue,
  listQueuedMilkEntries,
} from './offlineQueue'

describe('offlineQueue', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('deduplicates repeated entries for the same date, session and cow', () => {
    enqueueMilkEntry('2026-12-22', 'MORNING', 1, 5.5)
    enqueueMilkEntry('2026-12-22', 'MORNING', 1, 6.25)
    enqueueMilkEntry('2026-12-22', 'MORNING', 2, 4.0)

    const queued = listQueuedMilkEntries()
    expect(queued).toHaveLength(2)
    expect(queued.find(i => i.cowId === 1)?.litres).toBe(6.25)
  })

  it('flushes grouped batches and removes synced items on success', async () => {
    enqueueMilkEntry('2026-12-22', 'MORNING', 1, 5.0)
    enqueueMilkEntry('2026-12-22', 'MORNING', 2, 6.0)
    enqueueMilkEntry('2026-12-22', 'EVENING', 1, 4.5)

    const send = vi.fn().mockResolvedValue(undefined)
    const result = await flushMilkQueue(send)

    expect(send).toHaveBeenCalledTimes(2)
    expect(result).toEqual({ synced: 3, failed: [] })
    expect(listQueuedMilkEntries()).toHaveLength(0)
  })

  it('keeps failed batches queued while clearing succeeded ones', async () => {
    enqueueMilkEntry('2026-12-22', 'MORNING', 1, 5.0)
    enqueueMilkEntry('2026-12-22', 'EVENING', 1, 4.5)

    const send = vi.fn(async (_date, session) => {
      if (session === 'EVENING') throw new Error('Session locked')
    })

    const result = await flushMilkQueue(send)
    expect(result.synced).toBe(1)
    expect(result.failed).toEqual([{ key: '2026-12-22|EVENING', error: 'Session locked' }])
    expect(listQueuedMilkEntries()).toHaveLength(1)
    expect(listQueuedMilkEntries()[0].session).toBe('EVENING')

    clearQueuedMilkEntries([listQueuedMilkEntries()[0].key])
    expect(listQueuedMilkEntries()).toHaveLength(0)
  })
})
