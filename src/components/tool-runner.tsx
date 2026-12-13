'use client'

import { useId, useRef, useState, type FormEvent } from 'react'
import { ArrowUpRight, ChevronDown, CircleAlert, Info, Play, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { Exchange, Field, McpClient, RemoteTool } from '@/lib/mcp-client'
import { cn } from '@/lib/utils'
import type { Report, ReportItem } from '@/tools/types'
import { ButtonGroup } from './button-group'

type Values = Record<string, string>

type Outcome = { report: Report } | { error: string }

function exampleValues(fields: [string, Field][]): Values {
  return Object.fromEntries(fields.map(([name, field]) => [name, String(field.examples?.[0] ?? field.default ?? '')]))
}

/** Form values are strings. Empty ones are left out, and numbers are converted to match the schema. */
function toArguments(fields: [string, Field][], values: Values) {
  return Object.fromEntries(
    fields.flatMap(([name, { type }]) => {
      const value = values[name] ?? ''
      if (!value.trim()) return []
      return [[name, type === 'number' || type === 'integer' ? Number(value) : value]]
    })
  )
}

export function ToolRunner({
  tool,
  client,
  exchanges
}: {
  tool: RemoteTool
  client: McpClient
  exchanges: Exchange[]
}) {
  const fields = Object.entries(tool.inputSchema.properties ?? {})
  const [values, setValues] = useState(() => exampleValues(fields))
  const [running, setRunning] = useState(false)
  const [outcome, setOutcome] = useState<Outcome>()
  const [view, setView] = useState<'result' | 'messages'>('result')
  const output = useRef<HTMLDivElement>(null)

  const run = async (event: FormEvent) => {
    event.preventDefault()
    setRunning(true)
    try {
      const result = await client.callTool(tool.name, toArguments(fields, values))
      setOutcome(
        result.isError
          ? { error: result.content[0]?.text ?? 'The tool failed without a message.' }
          : { report: result.structuredContent as Report }
      )
    } catch (error) {
      setOutcome({ error: error instanceof Error ? error.message : 'The request failed.' })
    } finally {
      setRunning(false)
      // Bring the answer into view when it lands below the fold.
      requestAnimationFrame(() => {
        const top = output.current?.getBoundingClientRect().top ?? 0
        if (top > window.innerHeight - 200) output.current?.scrollIntoView({ block: 'center' })
      })
    }
  }

  return (
    <div className="grid min-w-0 gap-4">
      <form onSubmit={run} className="rounded-2xl bg-card p-5 sm:p-7">
        <h3 className="text-2xl font-semibold">{tool.title ?? tool.name}</h3>
        <p className="mt-1.5 max-w-[65ch] text-muted-foreground">{tool.description}</p>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          {fields.map(([name, field]) => (
            <ToolField
              key={name}
              name={name}
              field={field}
              required={tool.inputSchema.required?.includes(name) ?? false}
              value={values[name] ?? ''}
              onChange={(value) => setValues((all) => ({ ...all, [name]: value }))}
            />
          ))}
        </div>
        <button type="submit" disabled={running} className="button mt-6 max-sm:w-full">
          <Play aria-hidden />
          {running ? 'Running…' : 'Run tool'}
        </button>
      </form>

      <div ref={output} className="rounded-2xl bg-card p-5 sm:p-7">
        <ButtonGroup
          label="Output"
          value={view}
          onChange={setView}
          options={[
            { value: 'result', label: 'Result' },
            { value: 'messages', label: `Protocol messages (${exchanges.length})` }
          ]}
        />
        <div className="mt-5">
          {view === 'result' ? (
            <div aria-live="polite" aria-busy={running}>
              <Result outcome={outcome} />
            </div>
          ) : (
            <Messages exchanges={exchanges} />
          )}
        </div>
      </div>
    </div>
  )
}

function ToolField({
  name,
  field,
  required,
  value,
  onChange
}: {
  name: string
  field: Field
  required: boolean
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const multiline = String(field.examples?.[0] ?? '').includes('\n')
  const numeric = field.type === 'number' || field.type === 'integer'
  const shared = {
    id,
    name,
    value,
    required,
    'aria-describedby': field.description ? `${id}-hint` : undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value)
  }

  return (
    <div className={cn('min-w-0', multiline && 'sm:col-span-2')}>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {field.title ?? name}
        {!required && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </label>
      {field.enum ? (
        <div className="relative">
          <select {...shared} className="field appearance-none pr-11">
            <option value="">Any</option>
            {field.enum.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2" />
        </div>
      ) : multiline ? (
        <textarea
          {...shared}
          rows={12}
          maxLength={field.maxLength}
          spellCheck={false}
          wrap="off"
          className="field resize-y py-3.5 font-mono leading-relaxed sm:text-sm"
        />
      ) : (
        <input
          {...shared}
          type={numeric ? 'number' : 'text'}
          step={field.type === 'number' ? 'any' : undefined}
          min={field.minimum}
          max={field.maximum}
          maxLength={field.maxLength}
          autoComplete="off"
          spellCheck={false}
          className="field"
        />
      )}
      {field.description && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted-foreground">
          {field.description}
        </p>
      )}
    </div>
  )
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

function Result({ outcome }: { outcome?: Outcome }) {
  if (!outcome) {
    return <p className="text-muted-foreground">The example above is ready to go. Run it, or put in your own.</p>
  }
  if ('error' in outcome) {
    return (
      <p className="flex items-start gap-3 rounded-2xl bg-error-container p-4 wrap-anywhere text-error-container-foreground">
        <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
        {outcome.error}
      </p>
    )
  }

  const { summary, items } = outcome.report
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
                  {item.url ? (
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

function Messages({ exchanges }: { exchanges: Exchange[] }) {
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
