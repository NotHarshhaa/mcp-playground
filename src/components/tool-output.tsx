'use client'

import { ArrowUpRight, ChevronDown, CircleAlert, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { Content, Exchange, ToolResult } from '@/lib/mcp-client'
import { cn } from '@/lib/utils'
import type { Report, ReportItem } from '@/tools/types'
import { CopyButton } from './copy-button'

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
  return (
    <>
      <p className="text-xl font-medium wrap-anywhere">{summary}</p>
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

export function Messages({ exchanges }: { exchanges: Exchange[] }) {
  return (
    <>
      <p className="text-muted-foreground">
        Everything this page and the server have said to each other, newest first. Any MCP client sends the same
        messages.
      </p>
      <ul className="group-list mt-4">
        {exchanges.map(({ id, request, response, status, ms }) => (
          <li key={id} className="bg-muted!">
            <details className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 state-layer [&::-webkit-details-marker]:hidden">
                <code className="min-w-0 flex-1 truncate">
                  {request.method}
                  {typeof request.params?.name === 'string' && (
                    <span className="text-muted-foreground"> {request.params.name}</span>
                  )}
                </code>
                <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                  {status}, {ms} ms
                </span>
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
        ))}
      </ul>
    </>
  )
}

function Json({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-sm font-medium">{title}</p>
      <pre
        tabIndex={0}
        aria-label={title}
        className="max-h-80 overflow-auto rounded-xl bg-card p-4 font-mono text-sm leading-relaxed"
      >
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  )
}
