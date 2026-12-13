import { CronExpressionParser } from 'cron-parser'
import cronstrue from 'cronstrue'
import { z } from 'zod'
import { defineTool } from './types'

const RUNS = 5

export const explainCron = defineTool({
  name: 'explain_cron',
  title: 'Explain a cron schedule',
  description:
    'Translate a five-field cron expression into plain English and list its next five run times in a time zone.',
  input: z.object({
    expression: z
      .string()
      .min(1)
      .max(100)
      .meta({
        title: 'Cron expression',
        description: 'Minute, hour, day of month, month, day of week.',
        examples: ['30 2 * * 1-5']
      }),
    timezone: z
      .string()
      .max(60)
      .default('UTC')
      .meta({ title: 'Time zone', description: 'An IANA name such as Asia/Kolkata.', examples: ['Asia/Kolkata'] })
  }),
  run({ expression, timezone }) {
    const cron = expression.trim()
    if (cron.split(/\s+/).length !== 5) {
      throw new Error('Use exactly five fields: minute, hour, day of month, month, day of week.')
    }

    let format: Intl.DateTimeFormat
    try {
      format = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch {
      throw new Error(`"${timezone}" is not a known time zone. Try a name such as UTC or Asia/Kolkata.`)
    }

    let runs: Date[]
    let meaning: string
    try {
      runs = CronExpressionParser.parse(cron, { tz: timezone })
        .take(RUNS)
        .map((run) => run.toDate())
      meaning = cronstrue.toString(cron, { use24HourTimeFormat: true })
    } catch (error) {
      throw new Error(`"${cron}" is not a valid cron expression. ${error instanceof Error ? error.message : error}`)
    }

    return {
      summary: `${meaning} (${timezone}).`,
      items: runs.map((run, index) => ({
        title: format.format(run),
        detail: index === 0 ? `Next run, ${run.toISOString()}` : run.toISOString()
      }))
    }
  }
})
