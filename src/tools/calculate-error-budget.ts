import { z } from 'zod'
import { formatCount } from './ipv4'
import { defineTool } from './types'

const DAY = 86_400

function duration(seconds: number) {
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`
  const total = Math.round(seconds)
  const parts = [
    [Math.floor(total / DAY), 'd'],
    [Math.floor((total % DAY) / 3600), 'h'],
    [Math.floor((total % 3600) / 60), 'min'],
    [total % 60, 's']
  ] as const
  return parts
    .filter(([value]) => value)
    .slice(0, 2)
    .map(([value, unit]) => `${value} ${unit}`)
    .join(' ')
}

const percent = (value: number) => `${Number(value.toPrecision(3))}%`

/** Multi-window burn rates recommended in Google's SRE workbook for a 30-day budget. */
const ALERTS = [
  { rate: 14.4, window: '1 hour', spent: '2%', action: 'Page someone' },
  { rate: 6, window: '6 hours', spent: '5%', action: 'Page someone' },
  { rate: 1, window: '3 days', spent: '10%', action: 'Open a ticket' }
]

export const calculateErrorBudget = defineTool({
  name: 'calculate_error_budget',
  title: 'Calculate an error budget',
  description:
    'Turn an availability target (SLO) into allowed downtime, failed requests and burn-rate alert thresholds.',
  input: z.object({
    slo_percent: z
      .number()
      .min(50)
      .max(99.9999)
      .meta({ title: 'Availability target', description: 'A percentage, such as 99.9.', examples: [99.9] }),
    requests_per_month: z
      .number()
      .int()
      .min(1)
      .max(1_000_000_000_000)
      .optional()
      .meta({
        title: 'Requests per month',
        description: 'Adds the number of requests that may fail.',
        examples: [5_000_000]
      })
  }),
  run({ slo_percent, requests_per_month }) {
    const budget = (100 - slo_percent) / 100
    const down = (days: number) => duration(budget * days * DAY)
    return {
      summary: `${slo_percent}% allows ${down(30)} of downtime in 30 days.`,
      items: [
        { title: `${down(1)} a day`, detail: 'Allowed downtime' },
        { title: `${down(7)} a week`, detail: 'Allowed downtime' },
        { title: `${down(365)} a year`, detail: 'Allowed downtime' },
        ...(requests_per_month
          ? [
              {
                // Rounding first keeps 100 - 99.9 from losing a request to floating point.
                title: `${formatCount(Math.floor(Number((requests_per_month * budget).toFixed(6))))} failed requests a month`,
                detail: `Out of ${formatCount(requests_per_month)}`
              }
            ]
          : []),
        ...ALERTS.filter(({ rate }) => rate * budget < 1).map(({ rate, window, spent, action }) => ({
          title: `${action} at ${percent(rate * budget * 100)} errors over ${window}`,
          detail: `Burns the budget ${rate === 1 ? 'exactly on pace' : `${rate} times too fast`}, with ${spent} already spent`
        }))
      ]
    }
  }
})
