import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { createMcpServer } from '@/lib/mcp-server'
import { isRateLimited } from '@/lib/rate-limit'

const MAX_BODY_BYTES = 64 * 1024

// The server is public, read-only and uses no cookies, so any origin may call it.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Accept, Authorization, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID',
  'Access-Control-Max-Age': '86400'
}

const rpcError = (status: number, code: number, message: string, headers?: Record<string, string>) =>
  Response.json({ jsonrpc: '2.0', id: null, error: { code, message } }, { status, headers: { ...CORS, ...headers } })

export async function POST(request: Request) {
  const client =
    request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  if (isRateLimited(client)) {
    return rpcError(429, -32000, 'Too many requests. Try again in a minute.', { 'Retry-After': '60' })
  }

  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
    return rpcError(413, -32600, 'Request is too large.')
  }
  const body = await request.text()
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) return rpcError(413, -32600, 'Request is too large.')

  let parsedBody: unknown
  try {
    parsedBody = JSON.parse(body)
  } catch {
    return rpcError(400, -32700, 'Request body is not valid JSON.')
  }
  // Current MCP versions have no batches, and one batch would sidestep the rate limit.
  if (Array.isArray(parsedBody)) return rpcError(400, -32600, 'Batch requests are not supported.')

  // Stateless: a fresh server per request, so any instance can answer.
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true })
  await createMcpServer().connect(transport)
  const response = await transport.handleRequest(request, { parsedBody })
  for (const [name, value] of Object.entries(CORS)) response.headers.set(name, value)
  return response
}

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS })

// There are no sessions or server-sent streams, which the spec says to answer with 405.
const notAllowed = () =>
  rpcError(405, -32000, 'This is an MCP endpoint. Connect with an MCP client, or try it at the site root.', {
    Allow: 'POST, OPTIONS'
  })
export { notAllowed as DELETE, notAllowed as GET }
