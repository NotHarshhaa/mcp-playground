'use client'

import { useEffect, useState } from 'react'
import {
  Clock,
  Coins,
  Container,
  FileCode,
  FolderSearch,
  Gauge,
  Network,
  RotateCw,
  ScanSearch,
  Split,
  Workflow,
  Wrench,
  type LucideIcon
} from 'lucide-react'
import { McpClient, type Exchange, type RemoteTool, type ServerInfo } from '@/lib/mcp-client'
import type { SharedCall } from '@/lib/share'
import { cn } from '@/lib/utils'
import { ToolRunner } from './tool-runner'

const ICONS: Record<string, LucideIcon> = {
  check_kubernetes_yaml: FileCode,
  review_dockerfile: Container,
  review_github_workflow: Workflow,
  review_mcp_tool: ScanSearch,
  explain_cron: Clock,
  calculate_error_budget: Gauge,
  plan_subnets: Split,
  calculate_subnet: Network,
  estimate_token_cost: Coins,
  search_projects: FolderSearch
}

type Connection =
  | { state: 'connecting' }
  | { state: 'failed'; message: string }
  | { state: 'ready'; client: McpClient; server: ServerInfo; tools: RemoteTool[] }

/** Connects to one MCP server and lists its tools. Give it a new `key` to start over. */
export function Workbench({ url, isOwnServer, shared }: { url: string; isOwnServer: boolean; shared?: SharedCall }) {
  const [connection, setConnection] = useState<Connection>({ state: 'connecting' })
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const [selected, setSelected] = useState(shared?.tool)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    const client = new McpClient(url, (exchange) => {
      if (active) setExchanges((all) => [exchange, ...all])
    })
    client.connect().then(
      ({ server, tools }) => {
        if (active) setConnection({ state: 'ready', client, server, tools })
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
  }, [url, attempt])

  const retry = () => {
    setConnection({ state: 'connecting' })
    setExchanges([])
    setAttempt((count) => count + 1)
  }

  const tools = connection.state === 'ready' ? connection.tools : []
  const tool = tools.find(({ name }) => name === selected) ?? tools[0]

  return (
    <>
      <p role="status" className="mt-4 wrap-anywhere text-muted-foreground">
        {connection.state === 'ready' &&
          `Connected to ${connection.server.name} ${connection.server.version}, protocol ${connection.server.protocol}, ${tools.length} tool${tools.length === 1 ? '' : 's'}`}
        {connection.state === 'connecting' && 'Connecting to the server…'}
      </p>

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

      {connection.state === 'connecting' && (
        <div aria-hidden className="mt-6 grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <div className="h-80 animate-pulse rounded-2xl bg-muted lg:h-[38rem]" />
          <div className="h-[38rem] animate-pulse rounded-2xl bg-muted" />
        </div>
      )}

      {connection.state === 'ready' &&
        (tool ? (
          <div className="mt-6 grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
            <ul
              aria-label="Tools"
              className="no-scrollbar grid max-h-96 grid-cols-2 gap-1 overflow-y-auto rounded-xl sm:grid-cols-3 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:grid-cols-1 lg:gap-0.5 lg:rounded-2xl"
            >
              {tools.map(({ name, title, annotations }) => {
                const Icon = (isOwnServer && ICONS[name]) || Wrench
                const active = name === tool.name
                const label = title ?? annotations?.title
                return (
                  <li key={name} className="min-w-0">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelected(name)}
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
                        {label && <code className="hidden text-sm text-muted-foreground lg:block">{name}</code>}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <ToolRunner
              key={tool.name}
              tool={tool}
              client={connection.client}
              exchanges={exchanges}
              isOwnServer={isOwnServer}
              sharedArgs={shared?.tool === tool.name ? shared.args : undefined}
            />
          </div>
        ) : (
          <p className="mt-6 rounded-2xl bg-card p-6">This server works, but it does not offer any tools.</p>
        ))}
    </>
  )
}
