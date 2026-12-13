import { RATE_LIMIT_PER_MINUTE } from './site'

const WINDOW_MS = 60_000
const hits = new Map<string, number>()
let windowStart = 0

/**
 * Counts requests per client in fixed one-minute windows.
 * The count lives in memory, so each server instance keeps its own.
 */
export function isRateLimited(client: string, now = Date.now()): boolean {
  if (now - windowStart >= WINDOW_MS) {
    hits.clear()
    windowStart = now
  }
  const count = (hits.get(client) ?? 0) + 1
  hits.set(client, count)
  return count > RATE_LIMIT_PER_MINUTE
}
