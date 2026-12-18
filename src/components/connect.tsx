'use client'

import { useState } from 'react'
import { Download } from 'lucide-react'
import { MCP_URL } from '@/lib/site'
import { ButtonGroup } from './button-group'
import { CopyButton } from './copy-button'

const json = (value: unknown) => JSON.stringify(value, null, 2)

const CLIENTS = [
  {
    value: 'claude',
    label: 'Claude',
    step: 'In Claude, open Settings, then Connectors. Add a custom connector and paste this address.',
    code: MCP_URL
  },
  {
    value: 'claude-code',
    label: 'Claude Code',
    step: 'Run this in your terminal.',
    code: `claude mcp add --transport http harshhaa ${MCP_URL}`
  },
  {
    value: 'cursor',
    label: 'Cursor',
    step: 'Add this to ~/.cursor/mcp.json.',
    code: json({ mcpServers: { harshhaa: { url: MCP_URL } } }),
    install: `cursor://anysphere.cursor-deeplink/mcp/install?name=harshhaa&config=${encodeURIComponent(btoa(JSON.stringify({ url: MCP_URL })))}`
  },
  {
    value: 'vscode',
    label: 'VS Code',
    step: 'Add this to .vscode/mcp.json in your project.',
    code: json({ servers: { harshhaa: { type: 'http', url: MCP_URL } } }),
    install: `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: 'harshhaa', type: 'http', url: MCP_URL }))}`
  },
  {
    value: 'codex',
    label: 'Codex',
    step: 'Run this in your terminal.',
    code: `codex mcp add harshhaa --url ${MCP_URL}`
  },
  {
    value: 'gemini',
    label: 'Gemini CLI',
    step: 'Add this to ~/.gemini/settings.json.',
    code: json({ mcpServers: { harshhaa: { httpUrl: MCP_URL } } })
  },
  {
    value: 'inspector',
    label: 'MCP Inspector',
    step: 'Run this, then choose Streamable HTTP and enter the server address shown at the top of this page.',
    code: 'npx @modelcontextprotocol/inspector'
  }
] as const

export function Connect() {
  const [selected, setSelected] = useState<(typeof CLIENTS)[number]['value']>('claude')
  const client = CLIENTS.find(({ value }) => value === selected)!

  return (
    <div className="min-w-0 rounded-2xl bg-card p-5 sm:p-7">
      <ButtonGroup label="AI client" options={CLIENTS} value={selected} onChange={setSelected} />
      <p className="mt-6">{client.step}</p>
      <pre
        aria-label={`${client.label} setup`}
        className="mt-3 rounded-2xl wrap-anywhere whitespace-pre-wrap bg-muted p-5 font-mono text-sm leading-relaxed"
      >
        {client.code}
      </pre>
      <div className="mt-4 flex flex-wrap gap-2">
        <CopyButton key={selected} getText={client.code} className="button-tonal" />
        {'install' in client && (
          <a href={client.install} className="button">
            <Download aria-hidden />
            Add to {client.label}
          </a>
        )}
      </div>
    </div>
  )
}
