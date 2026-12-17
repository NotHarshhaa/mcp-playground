'use client'

import { useState } from 'react'
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  History,
  Info,
  RotateCcw,
  Trash2,
  TriangleAlert,
  type LucideIcon
} from 'lucide-react'
import type { Content, Exchange, ToolResult } from '@/lib/mcp-client'
import { cn } from '@/lib/utils'
import type { Report, ReportItem } from '@/tools/types'
import { CopyButton } from './copy-button'
import type { RunEntry } from './workbench'

export type Outcome = { result: ToolResult } | { error: string }

const textOf = ({ content = [], structuredContent }: ToolResult) =>
  content
    .flatMap(({ text }) => text ?? [])
    .join('\n\n')
    .trim() || (structuredContent === undefined ? '' : JSON.stringify(structuredContent, null, 2))

/** Tools on this server answer with a report. Other servers can send anything. */
function asReport(value: unknown): Report | undefined {
  const report = value as Partial<Report> | undefined
  const valid =
    typeof report?.summary === 'string' &&
    Array.isArray(report.items) &&
    report.items.every((item) => typeof item?.title === 'string')
  return valid ? (report as Report) : undefined
}

const TONES: Partial<Record<NonNullable<ReportItem['tone']>, { icon: LucideIcon; label: string; className: string }>> =
  {
    error: { icon: CircleAlert, label: 'Error', className: 'bg-error-container text-error-container-foreground' },
    warning: {
      icon: TriangleAlert,
      label: 'Warning',
      className: 'bg-warning-container text-warning-container-foreground'
    },
    info: { icon: Info, label: 'Suggestion', className: 'bg-tertiary-container text-tertiary-container-foreground' }
  }

export function Result({ outcome, hint }: { outcome?: Outcome; hint: string }) {
  if (!outcome) return <p className="text-muted-foreground">{hint}</p>

  const failure =
    'error' in outcome
      ? outcome.error
      : outcome.result.isError
        ? textOf(outcome.result) || 'The tool failed without a message.'
        : undefined
  if (failure !== undefined || 'error' in outcome) {
    return (
      <p className="flex items-start gap-3 rounded-2xl bg-error-container p-4 wrap-anywhere whitespace-pre-wrap text-error-container-foreground">
        <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
        <span className="min-w-0">{failure}</span>
      </p>
    )
  }

  const { result } = outcome
  const report = asReport(result.structuredContent)
  const text = textOf(result)
  return (
    <>
      {report ? <ReportView report={report} /> : <ContentView content={result.content ?? []} fallback={text} />}
      {text && <CopyButton getText={text} label="Copy result" className="button-tonal mt-5" />}
    </>
  )
}

function ReportView({ report: { summary, items } }: { report: Report }) {
  const counts = {
    error: items.filter((item) => item.tone === 'error').length,
    warning: items.filter((item) => item.tone === 'warning').length,
    info: items.filter((item) => item.tone === 'info').length
  }
  const hasSeverityCounts = counts.error + counts.warning + counts.info > 0

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xl font-medium wrap-anywhere">{summary}</p>
        {hasSeverityCounts && (
          <div className="flex flex-wrap gap-1.5 text-xs font-medium">
            {counts.error > 0 && (
              <span className="rounded-full bg-error-container px-2.5 py-1 text-error-container-foreground">
                {counts.error} {counts.error === 1 ? 'error' : 'errors'}
              </span>
            )}
            {counts.warning > 0 && (
              <span className="rounded-full bg-warning-container px-2.5 py-1 text-warning-container-foreground">
                {counts.warning} {counts.warning === 1 ? 'warning' : 'warnings'}
              </span>
            )}
            {counts.info > 0 && (
              <span className="rounded-full bg-tertiary-container px-2.5 py-1 text-tertiary-container-foreground">
                {counts.info} {counts.info === 1 ? 'suggestion' : 'suggestions'}
              </span>
            )}
          </div>
        )}
      </div>
      {items.length > 0 && (
        <ul className="group-list mt-4">
          {items.map((item, index) => {
            const tone = item.tone && TONES[item.tone]
            return (
              <li key={index} className="flex items-start gap-3.5 bg-muted! p-4">
                {tone && (
                  <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', tone.className)}>
                    <tone.icon aria-hidden className="size-4.5" />
                    <span className="sr-only">{tone.label}:</span>
                  </span>
                )}
                <div className="min-w-0 wrap-anywhere">
                  {item.url?.startsWith('https://') ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {item.title}
                      <ArrowUpRight aria-hidden className="ml-0.5 inline size-4" />
                    </a>
                  ) : (
                    <p className="font-medium">{item.title}</p>
                  )}
                  {item.detail && <p className="text-muted-foreground">{item.detail}</p>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

function ContentView({ content, fallback }: { content: Content[]; fallback: string }) {
  if (content.length === 0) {
    return fallback ? <TextBlock text={fallback} /> : <p>The tool finished and returned nothing to show.</p>
  }
  return (
    <div className="grid gap-3">
      {content.map((block, index) => {
        if (block.type === 'text') return <TextBlock key={index} text={block.text ?? ''} />
        if (block.type === 'image' && block.data && block.mimeType?.startsWith('image/')) {
          return (
            // eslint-disable-next-line @next/next/no-img-element -- inline data from the tool, nothing to optimise
            <img
              key={index}
              src={`data:${block.mimeType};base64,${block.data}`}
              alt="Returned by the tool"
              className="max-w-full rounded-2xl"
            />
          )
        }
        return <TextBlock key={index} text={JSON.stringify(block, null, 2)} />
      })}
    </div>
  )
}

function TextBlock({ text }: { text: string }) {
  let shown = text
  if (/^\s*[[{]/.test(text)) {
    try {
      shown = JSON.stringify(JSON.parse(text), null, 2)
    } catch {
      // Not JSON after all, so show it as it came.
    }
  }
  return (
    <pre
      tabIndex={0}
      aria-label="Tool output"
      className="max-h-[32rem] overflow-auto rounded-2xl bg-muted p-5 font-mono text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap"
    >
      {shown}
    </pre>
  )
}

export function Messages({ exchanges, onClear }: { exchanges: Exchange[]; onClear: () => void }) {
  const [filter, setFilter] = useState<'all' | 'calls' | 'errors'>('all')

  const isError = (ex: Exchange) => {
    const res = ex.response as { error?: unknown } | undefined
    return ex.status >= 400 || Boolean(res?.error)
  }

  const visible = exchanges.filter((ex) => {
    if (filter === 'calls') return ex.request.method === 'tools/call'
    if (filter === 'errors') return isError(ex)
    return true
  })

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          JSON-RPC messages between this browser and the server, newest first.
        </p>
        {exchanges.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'calls', 'errors'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={filter === mode}
                onClick={() => setFilter(mode)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  filter === mode
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:text-foreground'
                )}
              >
                {mode === 'all' ? 'All' : mode === 'calls' ? 'Tool calls' : 'Errors'}
              </button>
            ))}
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <Trash2 aria-hidden className="size-3.5" />
              Clear
            </button>
          </div>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-muted p-4 text-sm text-muted-foreground">
          {exchanges.length === 0 ? 'No protocol messages recorded yet.' : 'No messages match this filter.'}
        </p>
      ) : (
        <ul className="group-list mt-4">
          {visible.map((exchange) => {
            const { id, request, response, status, ms } = exchange
            const failed = isError(exchange)
            return (
              <li key={id} className="bg-muted!">
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 state-layer [&::-webkit-details-marker]:hidden">
                    <code className="min-w-0 flex-1 truncate text-sm">
                      {request.method}
                      {typeof request.params?.name === 'string' && (
                        <span className="text-muted-foreground"> {request.params.name}</span>
                      )}
                    </code>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2.5 py-0.5 font-mono text-xs font-medium tabular-nums',
                        failed
                          ? 'bg-error-container text-error-container-foreground'
                          : 'bg-primary-container text-primary-container-foreground'
                      )}
                    >
                      {status}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{ms} ms</span>
                    <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="grid gap-3 p-4 pt-1">
                    <Json title="Request" value={request} />
                    {response === undefined ? (
                      <p className="text-sm text-muted-foreground">Notifications get no reply.</p>
                    ) : (
                      <Json title="Response" value={response} />
                    )}
                  </div>
                </details>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

function Json({ title, value }: { title: string; value: unknown }) {
  const formatted = JSON.stringify(value, null, 2)
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="text-sm font-medium">{title}</p>
        <CopyButton getText={formatted} label="Copy" className="button-tonal min-h-7 px-3 text-xs" />
      </div>
      <pre
        tabIndex={0}
        aria-label={title}
        className="max-h-80 overflow-auto rounded-xl bg-card p-4 font-mono text-sm leading-relaxed"
      >
        {formatted}
      </pre>
    </div>
  )
}

export function HistoryView({
  history,
  onRestore
}: {
  history: RunEntry[]
  onRestore: (entry: RunEntry) => void
}) {
  if (history.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-muted p-4 text-sm text-muted-foreground">
        <History aria-hidden className="size-5 shrink-0" />
        <p>Run any tool to keep a session history here so you can compare results or restore previous inputs.</p>
      </div>
    )
  }

  return (
    <ul className="group-list">
      {history.map((entry) => {
        const failed = 'error' in entry.outcome || Boolean(entry.outcome.result.isError)
        return (
          <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 bg-muted! p-4">
            <div className="flex min-w-0 items-center gap-3">
              {failed ? (
                <CircleAlert aria-hidden className="size-5 shrink-0 text-destructive" />
              ) : (
                <CheckCircle2 aria-hidden className="size-5 shrink-0 text-primary" />
              )}
              <div className="min-w-0">
                <p className="truncate font-medium">{entry.toolTitle}</p>
                <p className="font-mono text-xs text-muted-foreground tabular-nums">
                  {entry.timestamp} · {entry.ms} ms
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onRestore(entry)}
              className="button button-tonal min-h-9 px-3.5 text-xs"
            >
              <RotateCcw aria-hidden className="size-3.5" />
              Restore
            </button>
          </li>
        )
      })}
    </ul>
  )
}
