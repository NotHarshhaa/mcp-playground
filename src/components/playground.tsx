'use client'

import { useEffect, useState } from 'react'
import {
  Clock,
  Coins,
  Container,
  FileCode,
  FolderSearch,
  Network,
  RotateCw,
  Wrench,
  type LucideIcon
} from 'lucide-react'
import { McpClient, type Exchange, type RemoteTool, type ServerInfo } from '@/lib/mcp-client'
import { cn } from '@/lib/utils'
import { ToolRunner } from './tool-runner'

const ICONS: Record<string, LucideIcon> = {
  check_kubernetes_yaml: FileCode,
  review_dockerfile: Container,
  explain_cron: Clock,
  calculate_subnet: Network,
  estimate_token_cost: Coins,
  search_projects: FolderSearch
}

type Connection =
  | { state: 'connecting' }
  | { state: 'failed'; message: string }
  | { state: 'ready'; client: McpClient; server: ServerInfo; tools: RemoteTool[] }

export function Playground() {
  const [connection, setConnection] = useState<Connection>({ state: 'connecting' })
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const [selected, setSelected] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    const client = new McpClient((exchange) => {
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
  }, [attempt])

  const retry = () => {
    setConnection({ state: 'connecting' })
    setExchanges([])
    setAttempt((count) => count + 1)
  }

  const tools = connection.state === 'ready' ? connection.tools : []
  const tool = tools.find(({ name }) => name === selected) ?? tools[0]

  return (
    <section id="playground" aria-labelledby="playground-title" className="scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 id="playground-title" className="text-3xl font-semibold sm:text-4xl">
          Pick a tool and run it
        </h2>
        <p role="status" className="text-muted-foreground">
          {connection.state === 'ready' &&
            `Connected to ${connection.server.name} ${connection.server.version}, protocol ${connection.server.protocol}`}
          {connection.state === 'connecting' && 'Connecting to the server…'}
        </p>
      </div>

      {connection.state === 'failed' && (
        <div
          role="alert"
          className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-error-container p-6 text-error-container-foreground"
        >
          <p>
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
          <div className="h-48 animate-pulse rounded-2xl bg-muted lg:h-[32rem]" />
          <div className="h-[32rem] animate-pulse rounded-2xl bg-muted" />
        </div>
      )}

      {connection.state === 'ready' && tool && (
        <div className="mt-6 grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <ul
            aria-label="Tools"
            className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:sticky lg:top-20 lg:grid-cols-1 lg:gap-0.5"
          >
            {tools.map(({ name, title }) => {
              const Icon = ICONS[name] ?? Wrench
              const active = name === tool.name
              return (
                <li key={name}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelected(name)}
                    className={cn(
                      'flex h-full min-h-15 w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-left transition-[border-radius,background-color] duration-200 lg:min-h-18 lg:gap-4 lg:rounded-md lg:px-4',
                      active
                        ? 'rounded-3xl bg-primary-container text-primary-container-foreground lg:rounded-3xl'
                        : 'bg-card hover:bg-tonal'
                    )}
                  >
                    <span
                      className={cn(
                        'flex shrink-0 items-center justify-center lg:size-11 lg:shape-cookie',
                        active ? 'lg:bg-primary lg:text-primary-foreground' : 'lg:bg-tonal lg:text-tonal-foreground'
                      )}
                    >
                      <Icon aria-hidden className="size-4.5 lg:size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm leading-tight font-medium lg:text-base">{title ?? name}</span>
                      <code className="hidden text-sm text-muted-foreground lg:block">{name}</code>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <ToolRunner key={tool.name} tool={tool} client={connection.client} exchanges={exchanges} />
        </div>
      )}
    </section>
  )
}
