/** A small MCP client that keeps every message, so the page can show the protocol at work. */

const PROTOCOL_VERSION = '2025-11-25'
const TIMEOUT_MS = 60_000
const MAX_TOOL_PAGES = 20

export interface Exchange {
  id: number
  request: { method: string; params?: Record<string, unknown> }
  /** Empty for notifications, which have no reply. */
  response?: unknown
  status: number
  ms: number
}

export interface Field {
  type?: string | string[]
  title?: string
  description?: string
  enum?: unknown[]
  anyOf?: Field[]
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
  annotations?: { title?: string; readOnlyHint?: boolean }
}

export interface ServerInfo {
  name: string
  version: string
  protocol: string
  instructions?: string
  capabilities?: Record<string, unknown>
}

export interface Content {
  type: string
  text?: string
  data?: string
  mimeType?: string
}

export interface ToolResult {
  isError?: boolean
  content?: Content[]
  structuredContent?: unknown
}

interface Reply {
  id?: unknown
  result?: unknown
  error?: { message: string }
}

/** Reads a server-sent event stream until the reply to `id` arrives. Other messages are skipped. */
async function readStream(body: ReadableStream<Uint8Array>, id: number): Promise<Reply | undefined> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      const events = (done ? `${buffer}\n\n` : buffer).split(/\r?\n\r?\n/)
      buffer = events.pop() ?? ''
      for (const event of events) {
        const data = event
          .split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n')
        if (!data) continue
        const message = JSON.parse(data) as Reply
        if (message.id === id && ('result' in message || 'error' in message)) return message
      }
      if (done) return undefined
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
}

export class McpClient {
  private nextId = 1
  private protocol?: string
  private session?: string

  constructor(
    private url: string,
    private onExchange: (exchange: Exchange) => void
  ) {}

  async connect(): Promise<{ server: ServerInfo; tools: RemoteTool[] }> {
    const init = (await this.send('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'mcp-playground-web', version: '1' }
    })) as
      | {
          protocolVersion: string
          serverInfo: { name: string; version: string }
          instructions?: string
          capabilities?: Record<string, unknown>
        }
      | undefined
    if (!init?.serverInfo) throw new Error('This address did not answer like an MCP server.')
    this.protocol = init.protocolVersion
    await this.send('notifications/initialized')

    const tools: RemoteTool[] = []
    let cursor: string | undefined
    for (let page = 0; page < MAX_TOOL_PAGES; page++) {
      const reply = (await this.send('tools/list', cursor ? { cursor } : undefined)) as {
        tools: RemoteTool[]
        nextCursor?: string
      }
      tools.push(...reply.tools)
      cursor = reply.nextCursor
      if (!cursor) break
    }
    return {
      server: {
        ...init.serverInfo,
        protocol: init.protocolVersion,
        instructions: init.instructions,
        capabilities: init.capabilities
      },
      tools
    }
  }

  callTool(name: string, args: Record<string, unknown>) {
    return this.send('tools/call', { name, arguments: args }) as Promise<ToolResult>
  }

  private async send(method: string, params?: Record<string, unknown>): Promise<unknown> {
    const id = this.nextId++
    const isNotification = method.startsWith('notifications/')
    const request = { jsonrpc: '2.0', ...(!isNotification && { id }), method, ...(params && { params }) }
    const started = performance.now()

    let response: Response
    let reply: Reply | undefined
    try {
      response = await fetch(this.url, {
        method: 'POST',
        credentials: 'omit',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          ...(this.protocol && { 'MCP-Protocol-Version': this.protocol }),
          ...(this.session && { 'Mcp-Session-Id': this.session })
        },
        body: JSON.stringify(request)
      })
      this.session ??= response.headers.get('mcp-session-id') ?? undefined

      if (response.body && response.headers.get('content-type')?.includes('text/event-stream')) {
        reply = await readStream(response.body, id)
      } else {
        const text = await response.text()
        // Some servers answer notifications and errors with plain text.
        if (text && !isNotification && (response.ok || text.startsWith('{'))) reply = JSON.parse(text) as Reply
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        throw new Error('The server took too long to answer.')
      }
      if (error instanceof SyntaxError) throw new Error('This address did not answer like an MCP server.')
      throw new Error(
        'The browser could not reach the server. It may be offline, or it may not allow calls from web pages.'
      )
    }

    const ms = Math.round(performance.now() - started)
    this.onExchange({ id, request, response: reply, status: response.status, ms })
    if (reply?.error) throw new Error(reply.error.message)
    if (response.status === 401 || response.status === 403) {
      throw new Error('This server needs a sign-in, which the playground does not support.')
    }
    if (!response.ok) throw new Error(`The server answered with HTTP ${response.status}.`)
    if (!isNotification && !reply) throw new Error('The server closed the connection without answering.')
    return reply?.result
  }
}
