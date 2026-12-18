import { parseAllDocuments } from 'yaml'
import type { ReportItem } from './types'

export type Json = Record<string, unknown>

export const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
export const asObject = (value: unknown): Json => (isObject(value) ? value : {})
export const asObjects = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : [])

/**
 * Parses every document. Broken ones become findings, and empty ones are dropped.
 * `merge` expands `<<` keys, which Kubernetes and Compose support but GitHub Actions does not.
 */
export function parseYaml(source: string, options?: { merge?: boolean }): { values: unknown[]; errors: ReportItem[] } {
  const values: unknown[] = []
  const errors: ReportItem[] = []
  for (const document of parseAllDocuments(source, options)) {
    if (document.errors.length === 0) {
      const value: unknown = document.toJS()
      if (value !== null && value !== undefined) values.push(value)
      continue
    }
    for (const error of document.errors.slice(0, 5)) {
      const line = error.linePos?.[0].line
      errors.push({
        tone: 'error',
        title: `YAML error${line ? ` on line ${line}` : ''}`,
        detail: error.message.split('\n')[0]!.replace(/ at line \d+, column \d+:?$/, '')
      })
    }
  }
  return { values, errors }
}
