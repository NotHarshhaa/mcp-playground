import { afterEach, describe, expect, it, vi } from 'vitest'
import { McpClient, type Exchange } from './mcp-client'

const INIT = { protocolVersion: '2025-11-25', serverInfo: { name: 's', version: '1' } }

/** Answers each method with a result, and records the requests. */
function serve(results: Record<string, unknown>) {
  const requests: { method: string; headers: Record<string, string> }[] = []
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const { id, method } = JSON.parse(String(init.body)) as { id?: number; method: string }
    requests.push({ method, headers: init.headers as Record<string, string> })
    if (id === undefined) return new Response(null, { status: 202 })
    const reply = method in results ? { result: results[method] } : { error: { code: -32601, message: 'No method' } }
    return Response.json({ jsonrpc: '2.0', id, ...reply })
  })
  return requests
}

afterEach(() => vi.unstubAllGlobals())

describe('McpClient', () => {
  it('connects to a server that has no tools', async () => {
    serve({ initialize: { ...INIT, capabilities: { prompts: {} } } })
    expect((await new McpClient('/mcp', () => {}).connect()).tools).toEqual([])
  })

  it('copes with a tool that has no input schema', async () => {
    serve({ initialize: { ...INIT, capabilities: { tools: {} } }, 'tools/list': { tools: [{ name: 'a' }] } })
    expect((await new McpClient('/mcp', () => {}).connect()).tools).toEqual([{ name: 'a', inputSchema: {} }])
  })

  it('sends the token with every request', async () => {
    const requests = serve({ initialize: INIT, 'tools/list': { tools: [] } })
    await new McpClient('/mcp', () => {}, 'abc').connect()
    expect(requests).toHaveLength(3)
    expect(requests.every(({ headers }) => headers.Authorization === 'Bearer abc')).toBe(true)
  })

  it('cancels a call, records it and tells the server', async () => {
    const methods: string[] = []
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
      const { method } = JSON.parse(String(init.body)) as { method: string }
      methods.push(method)
      if (method !== 'tools/call') return Promise.resolve(new Response(null, { status: 202 }))
      return new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)))
    })
    const exchanges: Exchange[] = []
    const controller = new AbortController()
    const call = new McpClient('/mcp', (exchange) => exchanges.push(exchange)).callTool('a', {}, controller.signal)
    controller.abort()
    await expect(call).rejects.toThrow('You cancelled')
    expect(exchanges[0]).toMatchObject({ status: 0, failure: 'You cancelled this call.' })
    expect(methods).toEqual(['tools/call', 'notifications/cancelled'])
  })

  it('explains a sign-in, even when the server sends its own error', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ error: { message: 'nope' } }, { status: 401 }))
    await expect(new McpClient('/mcp', () => {}).connect()).rejects.toThrow('needs a sign-in')
  })
})
