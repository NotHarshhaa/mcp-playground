'use client'

import { useRef, useState, type FormEvent } from 'react'
import { Link2, Play, Terminal, TriangleAlert } from 'lucide-react'
import type { Exchange, McpClient, RemoteTool } from '@/lib/mcp-client'
import { curlCommand, shareLink } from '@/lib/share'
import { ButtonGroup } from './button-group'
import { CopyButton } from './copy-button'
import { fieldsOf, initialValues, toArguments, ToolField } from './tool-field'
import { Messages, Result, type Outcome } from './tool-output'

export function ToolRunner({
  tool,
  client,
  exchanges,
  isOwnServer,
  sharedArgs
}: {
  tool: RemoteTool
  client: McpClient
  exchanges: Exchange[]
  isOwnServer: boolean
  sharedArgs?: Record<string, unknown>
}) {
  const [values, setValues] = useState(() => initialValues(tool, sharedArgs))
  const [running, setRunning] = useState(false)
  const [outcome, setOutcome] = useState<Outcome>()
  const [view, setView] = useState<'result' | 'messages'>('result')
  const output = useRef<HTMLDivElement>(null)

  const fields = fieldsOf(tool)
  const call = () => ({ tool: tool.name, args: toArguments(tool, values) })

  const run = async (event: FormEvent) => {
    event.preventDefault()
    setRunning(true)
    try {
      setOutcome({ result: await client.callTool(tool.name, call().args) })
    } catch (error) {
      setOutcome({ error: error instanceof Error ? error.message : 'The request failed.' })
    } finally {
      setRunning(false)
      // Bring the answer into view when it lands below the fold.
      requestAnimationFrame(() => {
        const top = output.current?.getBoundingClientRect().top ?? 0
        if (top > window.innerHeight - 200) output.current?.scrollIntoView({ block: 'start' })
      })
    }
  }

  return (
    <div className="grid min-w-0 gap-4">
      <form onSubmit={run} className="rounded-2xl bg-card p-5 sm:p-7">
        <h3 className="text-2xl font-semibold wrap-anywhere">{tool.title ?? tool.annotations?.title ?? tool.name}</h3>
        {tool.description && (
          <p className="mt-1.5 max-h-60 max-w-[65ch] overflow-y-auto wrap-anywhere whitespace-pre-line text-muted-foreground">
            {tool.description.trim()}
          </p>
        )}
        {!isOwnServer && tool.annotations?.readOnlyHint !== true && (
          <p className="mt-4 flex items-start gap-3 rounded-2xl bg-warning-container p-4 text-warning-container-foreground">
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
                onChange={(value) => setValues((all) => ({ ...all, [name]: value }))}
              />
            ))}
          </div>
        )}
        <div className="mt-6 flex flex-wrap gap-2">
          <button type="submit" disabled={running} className="button max-sm:w-full">
            <Play aria-hidden />
            {running ? 'Running…' : 'Run tool'}
          </button>
          {isOwnServer && (
            <>
              <CopyButton
                getText={() => shareLink(call(), window.location.origin)}
                label="Copy link"
                icon={Link2}
                className="button-tonal px-5 max-sm:flex-1"
              />
              <CopyButton
                getText={() => curlCommand(call())}
                label="Copy curl"
                icon={Terminal}
                className="button-tonal px-5 max-sm:flex-1"
              />
            </>
          )}
        </div>
      </form>

      <div ref={output} className="scroll-mt-20 rounded-2xl bg-card p-5 sm:p-7">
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
              <Result
                outcome={outcome}
                hint={
                  isOwnServer && !sharedArgs
                    ? 'The example above is ready to go. Run it, or put in your own.'
                    : 'Run the tool to see its answer here.'
                }
              />
            </div>
          ) : (
            <Messages exchanges={exchanges} />
          )}
        </div>
      </div>
    </div>
  )
}
