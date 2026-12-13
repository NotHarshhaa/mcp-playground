import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { describe, expect, it } from 'vitest'
import { createMcpServer } from '@/lib/mcp-server'
import { TOOLS } from '.'
import { checkManifest } from './check-kubernetes-yaml'
import { reviewDockerfileSource } from './review-dockerfile'
import { checkWorkflow } from './review-github-workflow'
import { checkToolDefinitions } from './review-mcp-tool'
import type { Report } from './types'

const run = (name: string, args: unknown) => TOOLS.find((tool) => tool.name === name)!.run(args)
const titles = (items: Report['items']) => items.map((item) => item.title).join('\n')

describe('MCP server', () => {
  it('lists every tool and runs each one with its own example input', async () => {
    const client = new Client({ name: 'test', version: '1' })
    const [a, b] = InMemoryTransport.createLinkedPair()
    await Promise.all([createMcpServer().connect(a), client.connect(b)])

    const { tools } = await client.listTools()
    expect(tools.map((tool) => tool.name)).toEqual(TOOLS.map((tool) => tool.name))

    for (const tool of tools) {
      const fields = Object.entries(tool.inputSchema.properties ?? {}) as [string, { examples?: unknown[] }][]
      const args = Object.fromEntries(
        fields.flatMap(([key, field]) => (field.examples ? [[key, field.examples[0]]] : []))
      )
      expect(Object.keys(args).length, tool.name).toBeGreaterThan(0)
      const result = await client.callTool({ name: tool.name, arguments: args })
      expect(result.isError, tool.name).toBeFalsy()
      expect((result.structuredContent as Report).items.length).toBeGreaterThan(0)
    }

    const failed = await client.callTool({ name: 'calculate_subnet', arguments: { cidr: '10.0.0.0/99' } })
    expect(failed.isError).toBe(true)
  })
})

describe('check_kubernetes_yaml', () => {
  it('passes a well-configured Deployment', () => {
    const good = `
apiVersion: apps/v1
kind: Deployment
metadata: { name: web }
spec:
  replicas: 2
  selector: { matchLabels: { app: web } }
  template:
    metadata: { labels: { app: web } }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: web
          image: registry.local:5000/web:1.2.3
          securityContext: { allowPrivilegeEscalation: false }
          resources: { requests: { cpu: 100m, memory: 64Mi }, limits: { memory: 128Mi } }
          readinessProbe: { httpGet: { path: /, port: 80 } }
          livenessProbe: { httpGet: { path: /, port: 80 } }`
    expect(checkManifest(good)).toEqual([])
  })

  it('treats a registry port as a port, not a tag', () => {
    const pod =
      'apiVersion: v1\nkind: Pod\nmetadata: {name: a}\nspec: {containers: [{name: a, image: "localhost:5000/a"}]}'
    expect(titles(checkManifest(pod))).toContain('unpinned image')
  })

  it('reports removed APIs, syntax errors and empty input', () => {
    expect(titles(checkManifest('apiVersion: batch/v1beta1\nkind: CronJob\nmetadata: {name: a}'))).toContain(
      'has been removed'
    )
    expect(titles(checkManifest('a: [1'))).toContain('YAML error')
    expect(() => checkManifest('# nothing')).toThrow('No Kubernetes resources')
  })
})

describe('review_dockerfile', () => {
  it('accepts a clean multi-stage build', () => {
    const good = `FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
FROM gcr.io/distroless/nodejs24:nonroot
COPY --from=build /app/dist /app
USER nonroot
CMD ["/app/server.js"]`
    expect(reviewDockerfileSource(good)).toEqual([])
  })

  it('joins continued lines and ignores heredoc bodies', () => {
    const source =
      'FROM debian:12\nRUN apt-get update && \\\n  # why\n  apt-get install curl\nRUN <<EOF\nsudo thing\nEOF\nUSER app'
    const found = titles(reviewDockerfileSource(source))
    expect(found).toContain('Line 2: apt install waits')
    expect(found).not.toContain('sudo')
  })
})

describe('calculators', () => {
  it('handles the edges of the IPv4 range', () => {
    const subnet = (cidr: string) => run('calculate_subnet', { cidr })
    expect(subnet('0.0.0.0/0').summary).toContain('4,294,967,296')
    expect(titles(subnet('0.0.0.0/0').items)).toContain('0.0.0.0 to 255.255.255.255')
    expect(titles(subnet('255.255.255.255/32').items)).toContain('1 usable host')
    expect(titles(subnet('10.0.17.5/20').items)).toContain('10.0.16.0 to 10.0.31.255')
    expect(titles(subnet('10.0.16.0/20').items)).toContain('4,091 usable in AWS')
  })

  it('adds up token costs', () => {
    const args = { input_tokens: 3000, output_tokens: 500, requests_per_day: 2000, input_price: 2, output_price: 10 }
    expect(run('estimate_token_cost', args).summary).toBe('About $660.00 a month.')
  })

  it('explains cron and rejects bad input', () => {
    const report = run('explain_cron', { expression: '30 2 * * 1-5', timezone: 'Asia/Kolkata' })
    expect(report.summary).toContain('02:30')
    expect(report.items).toHaveLength(5)
    expect(report.items[0]!.title).toContain('02:30')
    expect(() => run('explain_cron', { expression: '99 * * * *' })).toThrow('not a valid cron')
    expect(() => run('explain_cron', { expression: '* * * * *', timezone: 'Mars/Base' })).toThrow('time zone')
  })
})

describe('review_github_workflow', () => {
  const workflow = (on: string, steps: string, top = 'permissions: { contents: read }') =>
    titles(checkWorkflow(`on: ${on}\n${top}\njobs: { a: { runs-on: x, timeout-minutes: 5, steps: ${steps} } }`))

  it('passes a safe workflow', () => {
    expect(
      workflow('push', '[{ uses: actions/checkout@v5 }, { run: npm ci }, { run: "echo ${{ github.sha }}" }]')
    ).toBe('')
  })

  it('finds injection, unsafe checkouts, loose pins and unknown jobs', () => {
    expect(workflow('issues', '[{ run: "echo ${{ github.event.issue.title }}" }]')).toContain('script injection')
    expect(workflow('push', '[{ run: "echo ${{ github.head_ref }}" }]')).toContain('script injection')
    const checkout = '[{ uses: actions/checkout@v5, with: { ref: "${{ github.event.pull_request.head.sha }}" } }]'
    expect(workflow('[pull_request_target]', checkout)).toContain('untrusted code')
    expect(workflow('pull_request', checkout)).toBe('')
    expect(workflow('push', '[{ uses: a/b@v1 }]')).toContain('pin a/b')
    expect(workflow('push', `[{ uses: a/b@${'a'.repeat(40)} }]`)).toBe('')
    expect(titles(checkWorkflow('on: push\njobs: { a: { runs-on: x, needs: b, steps: [{ run: x }] } }'))).toContain(
      'needs a job that does not exist'
    )
    expect(() => checkWorkflow('kind: Pod')).toThrow('GitHub Actions')
  })
})

describe('review_mcp_tool', () => {
  it('finds nothing wrong with this server, read from its own tools/list reply', async () => {
    const client = new Client({ name: 'test', version: '1' })
    const [a, b] = InMemoryTransport.createLinkedPair()
    await Promise.all([createMcpServer().connect(a), client.connect(b)])
    const found = checkToolDefinitions(JSON.stringify({ result: await client.listTools() }))
    expect(found).toEqual([])
  })

  it('finds duplicate names and unknown required inputs', () => {
    const tool = { name: 'x', inputSchema: { type: 'object', required: ['nope'] } }
    const found = titles(checkToolDefinitions(JSON.stringify([tool, tool])))
    expect(found).toContain('more than once')
    expect(found).toContain('do not exist: nope')
    expect(() => checkToolDefinitions('{')).toThrow('not valid JSON')
  })
})

describe('planners', () => {
  it('plans subnets that fit, and refuses ones that do not', () => {
    const plan = run('plan_subnets', { vpc_cidr: '10.0.0.0/16', zones: 3, tiers: 'public, private' })
    expect(plan.summary).toBe('6 subnets of /19, with 8,187 usable addresses each.')
    expect(plan.items[5]).toEqual({ title: '10.0.160.0/19', detail: 'private, zone c' })
    expect(titles(plan.items)).toContain('2 more subnets')
    expect(() => run('plan_subnets', { vpc_cidr: '10.0.0.0/27', zones: 3, tiers: 'a' })).toThrow('do not fit')
    expect(() => run('plan_subnets', { vpc_cidr: '10.0.0.1/16' })).toThrow('10.0.0.0/16')
  })

  it('calculates an error budget', () => {
    const report = run('calculate_error_budget', { slo_percent: 99.9, requests_per_month: 5_000_000 })
    expect(report.summary).toBe('99.9% allows 43 min 12 s of downtime in 30 days.')
    expect(titles(report.items)).toContain('5,000 failed requests')
    expect(titles(report.items)).toContain('1.44% errors over 1 hour')
  })
})
