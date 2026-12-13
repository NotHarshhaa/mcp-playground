import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { TOOLS } from '@/tools'
import { reportSchema, reportToText } from '@/tools/types'
import { version } from '../../package.json'
import { SERVER_NAME, SITE_URL } from './site'

export function createMcpServer() {
  const server = new McpServer(
    { name: SERVER_NAME, title: 'Harshhaa MCP Playground', version, websiteUrl: SITE_URL },
    {
      instructions: 'Read-only DevOps and AI engineering helpers. No tool changes anything or contacts another system.'
    }
  )

  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        outputSchema: reportSchema,
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
      },
      (args: unknown) => {
        const report = tool.run(args)
        return { content: [{ type: 'text', text: reportToText(report) }], structuredContent: report }
      }
    )
  }
  return server
}
