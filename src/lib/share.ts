import { MCP_URL, SITE_URL } from './site'

export interface SharedCall {
  tool: string
  args: Record<string, unknown>
  /** The address of someone else's server. Empty for this site's own. */
  server?: string
}

/** Shared links come from strangers, so only web addresses get through. */
function webAddress(value: string | null): string | undefined {
  if (!value || !URL.canParse(value)) return undefined
  return /^https?:$/.test(new URL(value).protocol) ? value : undefined
}

/** The call lives after the #, so it never reaches a server until the visitor runs it. */
export function shareLink({ tool, args, server }: SharedCall, base = SITE_URL) {
  return `${base}/#${new URLSearchParams({ ...(server && { server }), tool, args: JSON.stringify(args) })}`
}

export function readShareLink(hash: string): SharedCall | undefined {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const tool = params.get('tool')
  if (!tool) return undefined
  const server = webAddress(params.get('server'))
  // Falling back to this site's server would run the call somewhere the sender never meant.
  if (params.has('server') && !server) return undefined
  const call = { tool, ...(server && { server }) }
  try {
    const args: unknown = JSON.parse(params.get('args') ?? '{}')
    const valid = typeof args === 'object' && args !== null && !Array.isArray(args)
    return { ...call, args: valid ? (args as Record<string, unknown>) : {} }
  } catch {
    return { ...call, args: {} }
  }
}

/** The server keeps no sessions, so a single request is enough to call a tool. */
export function curlCommand({ tool, args }: SharedCall, url = MCP_URL, needsToken = false) {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: args } })
  const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`
  return [
    // Plain addresses read better without quotes, but ? and & mean something to a shell.
    `curl -s ${/^[\w:/.-]+$/.test(url) ? url : quote(url)}`,
    "-H 'Content-Type: application/json'",
    "-H 'Accept: application/json, text/event-stream'",
    // The token itself stays out of the clipboard and the shell history.
    ...(needsToken ? ['-H "Authorization: Bearer $MCP_TOKEN"'] : []),
    `-d ${quote(body)}`
  ].join(' \\\n  ')
}
