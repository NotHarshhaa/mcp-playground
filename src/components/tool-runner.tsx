'use client'

import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import {
  CircleStop,
  Eraser,
  Link2,
  LoaderCircle,
  Play,
  RotateCcw,
  ShieldCheck,
  Terminal,
  TriangleAlert
} from 'lucide-react'
import type { Exchange, McpClient, RemoteTool } from '@/lib/mcp-client'
import { curlCommand, shareLink } from '@/lib/share'
import { cn } from '@/lib/utils'
import { ButtonGroup } from './button-group'
import { goToLine } from './code-area'
import { CopyButton } from './copy-button'
import { fieldsOf, initialValues, isCodeField, toArguments, ToolField } from './tool-field'
import { HistoryView, Messages, Result, type Outcome } from './tool-output'
import type { Draft, RunEntry } from './workbench'

export function ToolRunner({
  tool,
  client,
  serverUrl,
  hasToken,
  exchanges,
  onClearExchanges,
  history,
  onRecordRun,
  onRestoreRun,
  onClearHistory,
  isOwnServer,
  sharedArgs,
  draft = {},
  onDraft
}: {
  tool: RemoteTool
  client: McpClient
  serverUrl: string
  hasToken: boolean
  exchanges: Exchange[]
  onClearExchanges: () => void
  history: RunEntry[]
  onRecordRun: (entry: Omit<RunEntry, 'id' | 'timestamp'>) => void
  onRestoreRun: (entry: RunEntry) => void
  onClearHistory: () => void
  isOwnServer: boolean
  sharedArgs?: Record<string, unknown>
  /** Lives in the workbench, so input, results and running calls survive a look at another tool. */
  draft?: Draft
  onDraft: (change: Partial<Draft>) => void
}) {
  const { values = initialValues(tool, sharedArgs), outcome, ms: lastDurationMs, controller } = draft
  const running = controller !== undefined
  const [formError, setFormError] = useState<string>()
  const [view, setView] = useState<'result' | 'messages' | 'history'>('result')
  const form = useRef<HTMLFormElement>(null)
  const output = useRef<HTMLDivElement>(null)

  const fields = fieldsOf(tool)
  const hasCode = fields.some(([, field]) => isCodeField(field))
  const call = () => ({ tool: tool.name, args: toArguments(tool, values) })
  const toolTitle = tool.title ?? tool.annotations?.title ?? tool.name

  const run = async (event: FormEvent) => {
    event.preventDefault()
    if (running) return
    setFormError(undefined)
    let args: Record<string, unknown>
    try {
      args = call().args
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Check your inputs and try again.')
      return
    }

    const nextController = new AbortController()
    onDraft({ controller: nextController })
    setView('result')
    const started = performance.now()
    let nextOutcome: Outcome
    try {
      nextOutcome = { result: await client.callTool(tool.name, args, nextController.signal) }
    } catch (error) {
      nextOutcome = { error: error instanceof Error ? error.message : 'The request failed.' }
    }
    const ms = Math.round(performance.now() - started)

    onDraft({ outcome: nextOutcome, ms, controller: undefined })
    onRecordRun({ toolName: tool.name, toolTitle, values, outcome: nextOutcome, ms })

    // Bring the answer into view when it lands below the fold.
    requestAnimationFrame(() => {
      const top = output.current?.getBoundingClientRect().top ?? 0
      if (top > window.innerHeight - 200) output.current?.scrollIntoView({ block: 'start' })
    })
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      // Goes through the browser's own checks, just like the button.
      event.currentTarget.requestSubmit()
    }
  }

  const loadExample = () => {
    setFormError(undefined)
    onDraft({ values: initialValues(tool) })
  }

  const clearFields = () => {
    setFormError(undefined)
    onDraft({ values: Object.fromEntries(fields.map(([name]) => [name, ''])) })
  }

  return (
    <div className="grid min-w-0 gap-4">
      <form ref={form} onSubmit={run} onKeyDown={handleKeyDown} className="rounded-2xl bg-card p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-2xl font-semibold wrap-anywhere">{toolTitle}</h3>
            <code className="mt-1 inline-block text-xs text-muted-foreground">{tool.name}</code>
          </div>
          {(isOwnServer || tool.annotations?.readOnlyHint === true) && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-tonal px-3 py-1 text-xs font-medium text-tonal-foreground">
              <ShieldCheck aria-hidden className="size-3.5" />
              Read-only
            </span>
          )}
        </div>

        {tool.description && (
          <p className="mt-2.5 max-h-60 max-w-[65ch] overflow-y-auto wrap-anywhere whitespace-pre-line text-muted-foreground">
            {tool.description.trim()}
          </p>
        )}

        {!isOwnServer && tool.annotations?.readOnlyHint !== true && (
          <p className="mt-4 flex items-start gap-3 rounded-2xl bg-warning-container p-4 text-sm text-warning-container-foreground">
            <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
            The server does not mark this tool as read-only, so running it may change real data.
          </p>
        )}

        {fields.length > 0 && (
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {fields.map(([name, field]) => (
              <ToolField
                key={name}
                name={name}
                field={field}
                required={tool.inputSchema.required?.includes(name) ?? false}
                value={values[name] ?? ''}
                onChange={(value) => {
                  setFormError(undefined)
                  onDraft({ values: { ...values, [name]: value } })
                }}
              />
            ))}
          </div>
        )}

        {formError && (
          <p
            role="alert"
            className="mt-4 rounded-2xl bg-error-container px-4 py-3 text-sm text-error-container-foreground"
          >
            {formError}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={running}
            aria-keyshortcuts="Control+Enter Meta+Enter"
            title="Run tool (Ctrl+Enter / Cmd+Enter)"
            className="button max-sm:w-full"
          >
            {running ? <LoaderCircle aria-hidden className="animate-spin" /> : <Play aria-hidden />}
            {running ? 'Running…' : 'Run tool'}
          </button>
          {running && (
            <button
              type="button"
              onClick={() => controller.abort()}
              className="button button-tonal px-4 max-sm:flex-1"
            >
              <CircleStop aria-hidden />
              Cancel
            </button>
          )}

          {fields.length > 0 && (
            <>
              <button
                type="button"
                onClick={loadExample}
                className="button button-tonal px-4 max-sm:flex-1"
                title="Reset fields to example values"
              >
                <RotateCcw aria-hidden />
                Example
              </button>
              <button
                type="button"
                onClick={clearFields}
                className="button button-tonal px-4 max-sm:flex-1"
                title="Clear all fields"
              >
                <Eraser aria-hidden />
                Clear
              </button>
            </>
          )}

          <CopyButton
            getText={() =>
              shareLink({ ...call(), ...(!isOwnServer && { server: serverUrl }) }, window.location.origin)
            }
            label="Copy link"
            icon={Link2}
            onError={setFormError}
            className="button-tonal px-4 max-sm:flex-1"
          />
          <CopyButton
            getText={() => curlCommand(call(), isOwnServer ? undefined : serverUrl, hasToken)}
            label="Copy curl"
            icon={Terminal}
            onError={setFormError}
            className="button-tonal px-4 max-sm:flex-1"
          />
        </div>
      </form>

      <div ref={output} className="scroll-mt-20 rounded-2xl bg-card p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ButtonGroup
            label="Output"
            value={view}
            onChange={setView}
            options={[
              { value: 'result', label: 'Result' },
              { value: 'messages', label: `Protocol (${exchanges.length})` },
              { value: 'history', label: `History (${history.length})` }
            ]}
          />
          {view === 'result' && !running && lastDurationMs !== undefined && outcome && (
            <span className="rounded-full bg-muted px-3 py-1 font-mono text-xs text-muted-foreground tabular-nums">
              {lastDurationMs} ms
            </span>
          )}
        </div>

        <div className="mt-5">
          {view === 'result' && (
            <div aria-live="polite" aria-busy={running} className={cn('transition-opacity', running && 'opacity-50')}>
              <Result
                outcome={outcome}
                onGoToLine={hasCode ? (line) => goToLine(form.current, line) : undefined}
                hint={
                  isOwnServer && !sharedArgs
                    ? 'The example above is ready to go. Run it, or put in your own. Tip: press Ctrl+Enter (or Cmd+Enter) to run.'
                    : 'Run the tool to see its answer here.'
                }
              />
            </div>
          )}
          {view === 'messages' && <Messages exchanges={exchanges} onClear={onClearExchanges} />}
          {view === 'history' && (
            <HistoryView
              history={history}
              onClear={onClearHistory}
              onRestore={(entry) => {
                onRestoreRun(entry)
                setView('result')
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
}
