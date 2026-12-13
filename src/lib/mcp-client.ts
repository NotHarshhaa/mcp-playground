/** A small MCP client that keeps every message, so the page can show the protocol at work. */

const PROTOCOL_VERSION = '2025-11-25'

export interface Exchange {
  id: number
  request: { method: string; params?: Record<string, unknown> }
  /** Empty for notifications, which have no reply. */
  response?: unknown
  status: number
  ms: number
}

export interface Field {
  type?: string
  title?: string
  description?: string
  enum?: string[]
  examples?: unknown[]
  default?: unknown
  minimum?: number
  maximum?: number
  maxLength?: number
}

export interface RemoteTool {
  name: string
  title?: string
  description?: string
  inputSchema: { properties?: Record<string, Field>; required?: string[] }
}

export interface ServerInfo {
  name: string
  version: string
  protocol: string
}

export interface ToolResult {
  isError?: boolean
  content: { type: string; text?: string }[]
  structuredContent?: unknown
}

interface Reply {
  result?: unknown
  error?: { message: string }
}

export class McpClient {
  private nextId = 1
  private protocol?: string

  constructor(private onExchange: (exchange: Exchange) => void) {}

  async connect(): Promise<{ server: ServerInfo; tools: RemoteTool[] }> {
    const init = (await this.send('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'mcp-playground-web', version: '1' }
    })) as { protocolVersion: string; serverInfo: { name: string; version: string } }
    this.protocol = init.protocolVersion
    await this.send('notifications/initialized')
    const { tools } = (await this.send('tools/list')) as { tools: RemoteTool[] }
    return { server: { ...init.serverInfo, protocol: init.protocolVersion }, tools }
  }

  callTool(name: string, args: Record<string, unknown>) {
    return this.send('tools/call', { name, arguments: args }) as Promise<ToolResult>
  }

  private async send(method: string, params?: Record<string, unknown>): Promise<unknown> {
    const id = this.nextId++
    const request = {
      jsonrpc: '2.0',
      ...(method.startsWith('notifications/') ? {} : { id }),
      method,
      ...(params && { params })
    }
    const started = performance.now()
    const response = await fetch('/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(this.protocol && { 'MCP-Protocol-Version': this.protocol })
      },
      body: JSON.stringify(request)
    })
    const text = await response.text()
    const ms = Math.round(performance.now() - started)

    let reply: Reply | undefined
    try {
      reply = text ? JSON.parse(text) : undefined
    } catch {
      throw new Error(`The server sent an unreadable reply (HTTP ${response.status}).`)
    }
    this.onExchange({ id, request, response: reply, status: response.status, ms })
    if (reply?.error) throw new Error(reply.error.message)
    if (!response.ok) throw new Error(`The server answered with HTTP ${response.status}.`)
    return reply?.result
  }
}
