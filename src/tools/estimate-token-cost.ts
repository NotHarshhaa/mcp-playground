import { z } from 'zod'
import { defineTool } from './types'

const DAYS_PER_MONTH = 30

/** Amounts under a dollar keep three significant digits, so tiny costs do not round to zero. */
const money = (value: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: value > 0 && value < 1 ? Math.min(20, 2 - Math.floor(Math.log10(value))) : 2
  }).format(value)

const tokens = z.number().int().min(0).max(10_000_000)
const price = z.number().min(0).max(10_000)

export const estimateTokenCost = defineTool({
  name: 'estimate_token_cost',
  title: 'Estimate LLM cost',
  description:
    'Work out what an LLM workload costs per request, day and month. You supply the model prices, so the answer never relies on an out-of-date price list.',
  input: z.object({
    input_tokens: tokens.meta({
      title: 'Input tokens per request',
      description: 'System prompt, history and tool results included.',
      examples: [3000]
    }),
    output_tokens: tokens.meta({
      title: 'Output tokens per request',
      description: 'The average length of a reply.',
      examples: [500]
    }),
    requests_per_day: z
      .number()
      .int()
      .min(1)
      .max(1_000_000_000)
      .meta({ title: 'Requests per day', description: 'Every model call, not every user.', examples: [2000] }),
    input_price: price.meta({
      title: 'Input price',
      description: 'US dollars per million tokens.',
      examples: [2]
    }),
    output_price: price.meta({
      title: 'Output price',
      description: 'US dollars per million tokens.',
      examples: [10]
    })
  }),
  run({ input_tokens, output_tokens, requests_per_day, input_price, output_price }) {
    const input = (input_tokens * input_price) / 1_000_000
    const output = (output_tokens * output_price) / 1_000_000
    const request = input + output
    const daily = request * requests_per_day
    const monthly = daily * DAYS_PER_MONTH
    const inputShare = request ? Math.round((input / request) * 100) : 0

    return {
      summary: `About ${money(monthly)} a month.`,
      items: [
        { title: `${money(request)} per request`, detail: `${money(input)} input and ${money(output)} output` },
        { title: `${money(daily)} per day`, detail: `${requests_per_day.toLocaleString('en-US')} requests` },
        {
          title: `${money(monthly)} per month`,
          detail: `${DAYS_PER_MONTH} days. Input is ${inputShare}% of the cost`
        },
        {
          title: `${money(input * 0.25 * requests_per_day * DAYS_PER_MONTH)} a month saved by a 25% shorter prompt`,
          detail: 'Assumes the output length stays the same'
        }
      ]
    }
  }
})
