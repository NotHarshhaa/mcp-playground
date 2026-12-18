import { useSyncExternalStore } from 'react'

const KEY = 'mcp-playground:recent-servers'
const LIMIT = 5
const NONE: string[] = []
const listeners = new Set<() => void>()
let cached: { raw: string | null; value: string[] } = { raw: null, value: NONE }

function read(): string[] {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(KEY)
  } catch {
    // Storage can be blocked, and the page works without it.
  }
  if (raw !== cached.raw) {
    let value: unknown
    try {
      value = JSON.parse(raw ?? '[]')
    } catch {
      value = NONE
    }
    cached = { raw, value: Array.isArray(value) ? value.filter((url) => typeof url === 'string') : NONE }
  }
  return cached.value
}

function write(urls: string[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(urls))
  } catch {
    return
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Keeps an address for next time. Ones that may carry a key, in a query or as a login, are left out. */
export function rememberServer(address: string) {
  const { search, username, password } = new URL(address)
  if (search || username || password) return
  write([address, ...read().filter((url) => url !== address)].slice(0, LIMIT))
}

export const forgetServers = () => write([])

export const useRecentServers = () => useSyncExternalStore(subscribe, read, () => NONE)
