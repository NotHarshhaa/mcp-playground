'use client'

import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  Clock,
  Coins,
  Container,
  FileCode,
  FolderSearch,
  Gauge,
  Layers,
  MemoryStick,
  Network,
  RotateCw,
  ScanSearch,
  Search,
  Split,
  Workflow,
  Wrench,
  X,
  type LucideIcon
} from 'lucide-react'
import { McpClient, type Exchange, type RemoteTool, type ServerInfo } from '@/lib/mcp-client'
import type { SharedCall } from '@/lib/share'
import { cn } from '@/lib/utils'
import type { Values } from './tool-field'
import type { Outcome } from './tool-output'
import { ToolRunner } from './tool-runner'

const ICONS: Record<string, LucideIcon> = {
  check_kubernetes_yaml: FileCode,
  review_dockerfile: Container,
  review_docker_compose: Layers,
  review_github_workflow: Workflow,
  review_mcp_tool: ScanSearch,
  explain_cron: Clock,
  calculate_error_budget: Gauge,
  plan_subnets: Split,
  calculate_subnet: Network,
  estimate_token_cost: Coins,
  estimate_gpu_memory: MemoryStick,
  search_projects: FolderSearch
}

const MAX_EXCHANGES = 200
const MAX_HISTORY = 15

/** What a visitor has typed and got back for one tool. */
export interface Draft {
  values?: Values
  outcome?: Outcome
  ms?: number
  /** Set while a call is running. */
  controller?: AbortController
}

export interface RunEntry {
  id: number
  toolName: string
  toolTitle: string
  values: Values
  outcome: Outcome
  ms: number
  timestamp: string
}

type Connection =
  | { state: 'connecting' }
  | { state: 'failed'; message: string }
  | { state: 'ready'; client: McpClient; server: ServerInfo; tools: RemoteTool[] }

/** Connects to one MCP server and lists its tools. Give it a new `key` to start over. */
export function Workbench({
  url,
  token,
  isOwnServer,
  shared,
  onReady
}: {
  url: string
  token?: string
  isOwnServer: boolean
  shared?: SharedCall
  onReady?: () => void
}) {
  const [connection, setConnection] = useState<Connection>({ state: 'connecting' })
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const [history, setHistory] = useState<RunEntry[]>([])
  const [selected, setSelected] = useState(shared?.tool)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [query, setQuery] = useState('')
  const [showInfo, setShowInfo] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const filter = useRef<HTMLInputElement>(null)
  const runner = useRef<HTMLDivElement>(null)
  const handleReady = useEffectEvent(() => onReady?.())

  useEffect(() => {
    let active = true
    const client = new McpClient(
      url,
      (exchange) => {
        if (active) setExchanges((all) => [exchange, ...all].slice(0, MAX_EXCHANGES))
      },
      token
    )
    client.connect().then(
      ({ server, tools }) => {
        if (!active) return
        setConnection({ state: 'ready', client, server, tools })
        handleReady()
      },
      (error: unknown) => {
        if (active) {
          setConnection({ state: 'failed', message: error instanceof Error ? error.message : 'Unknown error' })
        }
      }
    )
    return () => {
      active = false
    }
  }, [url, token, attempt])

  const retry = () => {
    setConnection({ state: 'connecting' })
    setExchanges([])
    setAttempt((count) => count + 1)
  }

  const tools = useMemo(() => (connection.state === 'ready' ? connection.tools : []), [connection])
  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return tools
    return tools.filter(({ name, title, description, annotations }) => {
      const label = (title ?? annotations?.title ?? '').toLowerCase()
      return (
        name.toLowerCase().includes(q) ||
        label.includes(q) ||
        (description?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [tools, query])

  // The filter only narrows the list. It never swaps the tool someone is working on.
  const tool = tools.find(({ name }) => name === selected) ?? tools[0]
  const missingTool = shared && tools.length > 0 && !tools.some(({ name }) => name === shared.tool)

  const recordRun = (entry: Omit<RunEntry, 'id' | 'timestamp'>) => {
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    setHistory((prev) => [{ ...entry, id: Date.now() + Math.random(), timestamp }, ...prev].slice(0, MAX_HISTORY))
  }

  const updateDraft = (name: string, change: Partial<Draft>) =>
    setDrafts((all) => ({ ...all, [name]: { ...all[name], ...change } }))

  const restoreRun = ({ toolName, values, outcome, ms }: RunEntry) => {
    setSelected(toolName)
    updateDraft(toolName, { values, outcome, ms })
  }

  const selectTool = (name: string) => {
    setSelected(name)
    // On small screens the list sits above the form, so move down to it.
    requestAnimationFrame(() => {
      const top = runner.current?.getBoundingClientRect().top ?? 0
      if (top > window.innerHeight / 2) runner.current?.scrollIntoView({ block: 'start' })
    })
  }

  // "/" jumps to the filter, as on many developer sites.
  useEffect(() => {
    const focusFilter = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return
      // The other workbench stays mounted while it is hidden.
      if (!filter.current?.offsetParent) return
      event.preventDefault()
      filter.current.focus()
    }
    document.addEventListener('keydown', focusFilter)
    return () => document.removeEventListener('keydown', focusFilter)
  }, [])

  return (
    <>
      <div role="status" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2 wrap-anywhere">
          <span
            aria-hidden
            className={cn(
              'size-2.5 shrink-0 rounded-full',
              connection.state === 'ready' && 'bg-primary',
              connection.state === 'connecting' && 'animate-pulse bg-warning-container-foreground',
              connection.state === 'failed' && 'bg-destructive'
            )}
          />
          {connection.state === 'ready' &&
            `Connected to ${connection.server.name} ${connection.server.version} · protocol ${connection.server.protocol} · ${tools.length} tool${tools.length === 1 ? '' : 's'}`}
          {connection.state === 'connecting' && 'Connecting to the server…'}
          {connection.state === 'failed' && 'Connection failed'}
        </span>
        {connection.state === 'ready' &&
          (connection.server.instructions ||
            (connection.server.capabilities && Object.keys(connection.server.capabilities).length > 0)) && (
            <button
              type="button"
              aria-expanded={showInfo}
              onClick={() => setShowInfo((open) => !open)}
              className="inline-flex items-center gap-1 rounded-full bg-tonal px-3 py-1 text-xs font-medium text-tonal-foreground transition-colors hover:bg-primary-container hover:text-primary-container-foreground"
            >
              Server info
              <ChevronDown aria-hidden className={cn('size-3.5 transition-transform', showInfo && 'rotate-180')} />
            </button>
          )}
      </div>

      {connection.state === 'ready' && showInfo && (
        <div className="mt-3 grid gap-3 rounded-2xl bg-card p-4 text-sm sm:grid-cols-2 sm:p-5">
          {connection.server.instructions && (
            <div>
              <p className="font-medium text-foreground">Instructions</p>
              <p className="mt-1 wrap-anywhere text-muted-foreground">{connection.server.instructions}</p>
            </div>
          )}
          {connection.server.capabilities && (
            <div>
              <p className="font-medium text-foreground">Capabilities</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {Object.keys(connection.server.capabilities).map((cap) => (
                  <code key={cap} className="rounded-lg bg-muted px-2.5 py-1 text-xs text-foreground">
                    {cap}
                  </code>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {connection.state === 'failed' && (
        <div
          role="alert"
          className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-error-container p-6 text-error-container-foreground"
        >
          <p className="min-w-0 flex-1 basis-72 wrap-anywhere">
            <strong className="block font-semibold">Could not connect to the MCP server</strong>
            {connection.message}
          </p>
          <button type="button" onClick={retry} className="button">
            <RotateCw aria-hidden />
            Try again
          </button>
        </div>
      )}

      {missingTool && (
        <p className="mt-4 rounded-2xl bg-warning-container p-4 text-sm wrap-anywhere text-warning-container-foreground">
          The link asks for a tool called {shared.tool}, which this server does not have. Here are the ones it does.
        </p>
      )}

      {connection.state === 'connecting' && (
        <div aria-hidden className="mt-6 grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <div className="h-80 animate-pulse rounded-2xl bg-muted lg:h-[38rem]" />
          <div className="h-[38rem] animate-pulse rounded-2xl bg-muted" />
        </div>
      )}

      {connection.state === 'ready' &&
        (tool ? (
          <div className="mt-6 grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
            <div className="lg:sticky lg:top-20">
              {tools.length > 5 && (
                <div className="relative mb-2">
                  <Search
                    aria-hidden
                    className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <input
                    ref={filter}
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') setQuery('')
                      if (event.key === 'Enter' && filteredTools[0]) selectTool(filteredTools[0].name)
                    }}
                    placeholder={`Filter ${tools.length} tools, or press /`}
                    aria-label="Filter tools"
                    className="field min-h-11 rounded-2xl bg-card pr-9 pl-10 text-sm [&::-webkit-search-cancel-button]:hidden"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear filter"
                      className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>
              )}

              {filteredTools.length > 0 ? (
                <ul
                  aria-label="Tools"
                  className="styled-scrollbar grid max-h-96 grid-cols-2 gap-1 overflow-y-auto rounded-xl sm:grid-cols-3 lg:max-h-[calc(100dvh-9.5rem)] lg:grid-cols-1 lg:gap-0.5 lg:rounded-2xl"
                >
                  {filteredTools.map(({ name, title, annotations }) => {
                    const Icon = (isOwnServer && ICONS[name]) || Wrench
                    const active = name === tool.name
                    const label = title ?? annotations?.title
                    return (
                      <li key={name} className="min-w-0">
                        <button
                          type="button"
                          aria-pressed={active}
                          onClick={() => selectTool(name)}
                          className={cn(
                            'flex h-full min-h-15 w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left transition-[border-radius,background-color] duration-200 focus-visible:-outline-offset-2 lg:gap-4 lg:rounded-md lg:px-4',
                            active
                              ? 'rounded-3xl bg-primary-container text-primary-container-foreground lg:rounded-3xl'
                              : 'bg-card hover:bg-tonal'
                          )}
                        >
                          <span
                            className={cn(
                              'flex shrink-0 items-center justify-center lg:size-10 lg:shape-cookie',
                              active ? 'lg:bg-primary lg:text-primary-foreground' : 'lg:bg-tonal lg:text-tonal-foreground'
                            )}
                          >
                            <Icon aria-hidden className="size-4.5" />
                          </span>
                          <span className="min-w-0 wrap-anywhere">
                            <span className="block text-sm leading-tight font-medium lg:text-base">{label ?? name}</span>
                            {label && <code className="hidden text-xs text-muted-foreground lg:block">{name}</code>}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <div className="rounded-2xl bg-card p-5 text-sm text-muted-foreground">
                  No tools match “{query}”.
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="ml-2 font-medium text-primary hover:underline"
                  >
                    Clear filter
                  </button>
                </div>
              )}
            </div>

            <div ref={runner} className="min-w-0 scroll-mt-20">
              <ToolRunner
                key={tool.name}
                tool={tool}
                client={connection.client}
                serverUrl={url}
                hasToken={Boolean(token)}
                exchanges={exchanges}
                onClearExchanges={() => setExchanges([])}
                history={history}
                onRecordRun={recordRun}
                onRestoreRun={restoreRun}
                onClearHistory={() => setHistory([])}
                isOwnServer={isOwnServer}
                sharedArgs={shared?.tool === tool.name ? shared.args : undefined}
                draft={drafts[tool.name]}
                onDraft={(change) => updateDraft(tool.name, change)}
              />
            </div>
          </div>
        ) : (
          <p className="mt-6 rounded-2xl bg-card p-6">This server works, but it does not offer any tools.</p>
        ))}
    </>
  )
}
