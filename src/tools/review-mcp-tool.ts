import { z } from 'zod'
import { defineTool, reviewReport, type ReportItem } from './types'
import { asObject, asObjects, isObject, type Json } from './yaml'

const CHANGES_DATA = /(^|[_.-])(delete|remove|drop|destroy|purge|terminate|update|write|create|send|deploy)([_.-]|$)/i
const SHORT_DESCRIPTION = 40

function checkDefinition(tool: Json): ReportItem[] {
  const name = typeof tool.name === 'string' ? tool.name : ''
  const description = typeof tool.description === 'string' ? tool.description.trim() : ''
  const findings: ReportItem[] = []
  const add = (tone: ReportItem['tone'], title: string, detail: string) =>
    findings.push({ tone, title: `${name || 'Unnamed tool'}: ${title}`, detail })

  if (!name) add('error', 'name is missing', 'Clients call tools by name.')
  else if (!/^[\w.-]{1,128}$/.test(name)) {
    add('warning', 'unusual name', 'Use up to 128 letters, digits, underscores, hyphens and dots.')
  }

  if (!description) {
    add('error', 'no description', 'The model decides when to use a tool from its description.')
  } else if (description.length < SHORT_DESCRIPTION) {
    add('warning', 'very short description', 'Say what it does, when to use it and what it returns.')
  }

  if (!isObject(tool.inputSchema)) {
    add('error', 'no inputSchema', 'MCP requires one. Use {"type": "object"} for a tool without inputs.')
  } else {
    const { type, properties: rawProperties, required } = tool.inputSchema
    if (type !== 'object') add('error', 'inputSchema is not an object', 'Set its type to "object".')
    const properties = asObject(rawProperties)
    const undescribed = Object.keys(properties).filter((key) => !asObject(properties[key]).description)
    if (undescribed.length) {
      add(
        'warning',
        `inputs without a description: ${undescribed.join(', ')}`,
        'The model has to guess what to pass and in what format.'
      )
    }
    const unknown = (Array.isArray(required) ? required : []).filter((key) => !Object.hasOwn(properties, String(key)))
    if (unknown.length) {
      add(
        'error',
        `required inputs that do not exist: ${unknown.join(', ')}`,
        'Every required name must be listed under properties.'
      )
    }
  }

  const annotations = asObject(tool.annotations)
  const changesData = CHANGES_DATA.test(name.replace(/([a-z\d])([A-Z])/g, '$1_$2'))
  if (changesData && annotations.readOnlyHint === true) {
    add(
      'error',
      'marked read-only, but the name says otherwise',
      'Clients may skip asking the user before they run it.'
    )
  } else if (Object.keys(annotations).length === 0) {
    add(
      changesData ? 'warning' : 'info',
      'no annotations',
      'Set readOnlyHint and destructiveHint so clients know when to ask the user first.'
    )
  }
  if (!tool.outputSchema) {
    add('info', 'no outputSchema', 'With one, clients can check and use the result as structured data.')
  }
  return findings
}

export function checkToolDefinitions(source: string): ReportItem[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(source)
  } catch (error) {
    throw new Error(`This is not valid JSON. ${error instanceof Error ? error.message : ''}`)
  }
  // Accepts one tool, a list, or a whole tools/list reply.
  const body = asObject(isObject(parsed) && isObject(parsed.result) ? parsed.result : parsed)
  const tools = asObjects(Array.isArray(parsed) ? parsed : (body.tools ?? [parsed]))
  if (tools.length === 0) throw new Error('No tool definitions found.')

  const names = tools.map(({ name }) => name)
  const repeated = [...new Set(names.filter((name, index) => name && names.indexOf(name) !== index))]
  return [
    ...repeated.map((name) => ({
      tone: 'error' as const,
      title: `${name}: name used more than once`,
      detail: 'Tool names must be unique within a server.'
    })),
    ...tools.flatMap(checkDefinition)
  ]
}

const EXAMPLE = JSON.stringify(
  {
    name: 'delete_namespace',
    description: 'Deletes a namespace',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string' }, force: { type: 'boolean', description: 'Skip the grace period.' } },
      required: ['name', 'cluster']
    },
    annotations: { readOnlyHint: true }
  },
  null,
  2
)

export const reviewMcpTool = defineTool({
  name: 'review_mcp_tool',
  title: 'Review an MCP tool',
  description:
    'Check MCP tool definitions for problems that confuse models or mislead users: weak descriptions, undocumented inputs, broken schemas and wrong safety hints.',
  input: z.object({
    definition: z
      .string()
      .min(1)
      .max(50_000)
      .meta({
        title: 'Tool definition',
        description: 'JSON for one tool, a list, or a tools/list reply.',
        examples: [EXAMPLE]
      })
  }),
  run: ({ definition }) => reviewReport(checkToolDefinitions(definition), 'No problems found by these checks.')
})
