import { MCP_URL, SITE_URL } from './site'

export interface SharedCall {
  tool: string
  args: Record<string, unknown>
}

/** The call lives after the #, so it never reaches a server until the visitor runs it. */
export function shareLink({ tool, args }: SharedCall, base = SITE_URL) {
  return `${base}/#${new URLSearchParams({ tool, args: JSON.stringify(args) })}`
}

export function readShareLink(hash: string): SharedCall | undefined {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const tool = params.get('tool')
  if (!tool) return undefined
  try {
    const args: unknown = JSON.parse(params.get('args') ?? '{}')
    const valid = typeof args === 'object' && args !== null && !Array.isArray(args)
    return { tool, args: valid ? (args as Record<string, unknown>) : {} }
  } catch {
    return { tool, args: {} }
  }
}

/** The server keeps no sessions, so a single request is enough to call a tool. */
export function curlCommand({ tool, args }: SharedCall, url = MCP_URL) {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: args } })
  return [
    `curl -s ${url}`,
    "-H 'Content-Type: application/json'",
    "-H 'Accept: application/json, text/event-stream'",
    `-d '${body.replaceAll("'", `'\\''`)}'`
  ].join(' \\\n  ')
}
