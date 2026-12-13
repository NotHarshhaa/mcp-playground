import { z } from 'zod'

export const TONES = ['ok', 'info', 'warning', 'error'] as const

/** Every tool answers in this shape, so clients and the playground need one renderer. */
export const reportSchema = z.object({
  summary: z.string(),
  items: z.array(
    z.object({
      title: z.string(),
      detail: z.string().optional(),
      tone: z.enum(TONES).optional(),
      url: z.string().optional()
    })
  )
})

export type Report = z.infer<typeof reportSchema>
export type ReportItem = Report['items'][number]

export interface Tool {
  name: string
  title: string
  description: string
  input: z.ZodObject
  run: (args: unknown) => Report
}

/** Ties the type of `run`'s arguments to the input schema. */
export function defineTool<S extends z.ZodObject>(tool: {
  name: string
  title: string
  description: string
  input: S
  run: (args: z.infer<S>) => Report
}): Tool {
  return { ...tool, run: (args) => tool.run(tool.input.parse(args)) }
}

const SEVERITY = { error: 0, warning: 1, info: 2, ok: 3 } as const

/** Turns review findings into a report, worst first. */
export function reviewReport(findings: ReportItem[], allClear: string): Report {
  if (findings.length === 0) return { summary: allClear, items: [] }

  const items = [...findings].sort((a, b) => SEVERITY[a.tone ?? 'info'] - SEVERITY[b.tone ?? 'info'])
  const count = (tone: ReportItem['tone'], word: string) => {
    const total = items.filter((item) => item.tone === tone).length
    return total ? [`${total} ${word}${total === 1 ? '' : 's'}`] : []
  }
  const parts = [...count('error', 'error'), ...count('warning', 'warning'), ...count('info', 'suggestion')]
  return { summary: `Found ${parts.join(', ')}.`, items }
}

export function reportToText({ summary, items }: Report): string {
  const lines = items.map(({ title, detail, tone, url }) => {
    const label = tone && tone !== 'ok' ? `[${tone}] ` : ''
    return `- ${label}${title}${detail ? `: ${detail}` : ''}${url ? ` (${url})` : ''}`
  })
  return [summary, ...lines].join('\n')
}
