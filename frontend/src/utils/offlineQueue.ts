import type { MilkingSession } from '../types'

export interface QueuedMilkEntry {
  /** Idempotency key: `${date}|${session}|${cowId}` */
  key: string
  date: string
  session: MilkingSession
  cowId: number
  litres: number
  queuedAt: string
}

const STORAGE_KEY = 'dairytrack:offline-milk-queue'

export function buildMilkEntryKey(date: string, session: MilkingSession, cowId: number): string {
  return `${date}|${session}|${cowId}`
}

export function listQueuedMilkEntries(): QueuedMilkEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveQueue(items: QueuedMilkEntry[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
}

/**
 * Adds or updates a milk entry in the offline queue.
 * Duplicate (date, session, cowId) entries overwrite the previous draft so
 * reconnecting never sends duplicate rows to the server.
 */
export function enqueueMilkEntry(
  date: string,
  session: MilkingSession,
  cowId: number,
  litres: number,
): QueuedMilkEntry {
  const key = buildMilkEntryKey(date, session, cowId)
  const item: QueuedMilkEntry = {
    key,
    date,
    session,
    cowId,
    litres,
    queuedAt: new Date().toISOString(),
  }
  const existing = listQueuedMilkEntries().filter(entry => entry.key !== key)
  saveQueue([...existing, item])
  return item
}

export function clearQueuedMilkEntries(keys: string[]): void {
  const drop = new Set(keys)
  saveQueue(listQueuedMilkEntries().filter(entry => !drop.has(entry.key)))
}

export interface FlushResult {
  synced: number
  failed: { key: string; error: string }[]
}

/**
 * Groups queued entries by (date, session) and submits each batch via `send`.
 * Successfully synced batches are removed; failed batches stay queued for retry.
 */
export async function flushMilkQueue(
  send: (date: string, session: MilkingSession, entries: { cowId: number; litres: number }[]) => Promise<void>,
): Promise<FlushResult> {
  const items = listQueuedMilkEntries()
  if (items.length === 0) return { synced: 0, failed: [] }

  const groups = new Map<string, QueuedMilkEntry[]>()
  for (const item of items) {
    const groupKey = `${item.date}|${item.session}`
    const bucket = groups.get(groupKey) ?? []
    bucket.push(item)
    groups.set(groupKey, bucket)
  }

  let synced = 0
  const syncedKeys: string[] = []
  const failed: { key: string; error: string }[] = []

  for (const [groupKey, groupItems] of groups.entries()) {
    const { date, session } = groupItems[0]
    try {
      await send(
        date,
        session,
        groupItems.map(i => ({ cowId: i.cowId, litres: i.litres })),
      )
      synced += groupItems.length
      syncedKeys.push(...groupItems.map(i => i.key))
    } catch (err) {
      failed.push({
        key: groupKey,
        error: err instanceof Error ? err.message : 'Sync failed',
      })
    }
  }

  if (syncedKeys.length > 0) {
    clearQueuedMilkEntries(syncedKeys)
  }
  return { synced, failed }
}
