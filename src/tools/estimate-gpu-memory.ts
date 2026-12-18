import { z } from 'zod'
import { formatCount } from './ipv4'
import { defineTool } from './types'

const GIB = 2 ** 30
const OVERHEAD = 0.1
const CARDS = [16, 24, 48, 80]
const BYTES = { '16-bit': 2, '8-bit': 1, '4-bit': 0.5 } as const

const gib = (bytes: number) => `${Number((bytes / GIB).toFixed(bytes < 10 * GIB ? 2 : 1))} GiB`

export const estimateGpuMemory = defineTool({
  name: 'estimate_gpu_memory',
  title: 'Estimate GPU memory',
  description:
    'Estimate the GPU memory needed to serve an open-weight LLM: weights, key-value cache for the context and concurrency you want, and how many cards that takes.',
  input: z.object({
    parameters_billion: z
      .number()
      .min(0.01)
      .max(10_000)
      .meta({ title: 'Parameters', description: 'In billions, such as 8 for an 8B model.', examples: [8] }),
    precision: z
      .enum(['16-bit', '8-bit', '4-bit'])
      .default('16-bit')
      .meta({ title: 'Weight precision', description: 'Quantized weights use 8 or 4 bits.' }),
    layers: z
      .number()
      .int()
      .min(1)
      .max(1000)
      .meta({ title: 'Layers', description: 'num_hidden_layers in config.json.', examples: [32] }),
    kv_heads: z
      .number()
      .int()
      .min(1)
      .max(1024)
      .meta({ title: 'Key-value heads', description: 'num_key_value_heads in config.json.', examples: [8] }),
    head_size: z
      .number()
      .int()
      .min(1)
      .max(4096)
      .meta({
        title: 'Head size',
        description: 'head_dim, or hidden_size divided by num_attention_heads.',
        examples: [128]
      }),
    context_tokens: z
      .number()
      .int()
      .min(1)
      .max(100_000_000)
      .meta({ title: 'Tokens per request', description: 'Prompt and reply together.', examples: [8192] }),
    concurrent_requests: z
      .number()
      .int()
      .min(1)
      .max(100_000)
      .default(1)
      .meta({ title: 'Requests at once', description: 'Each one needs its own cache.', examples: [4] })
  }),
  run({ parameters_billion, precision, layers, kv_heads, head_size, context_tokens, concurrent_requests }) {
    const weights = parameters_billion * 1e9 * BYTES[precision]
    // One key and one value per layer and head, stored as 16-bit numbers.
    const perToken = 2 * layers * kv_heads * head_size * 2
    const perRequest = perToken * context_tokens
    const cache = perRequest * concurrent_requests
    const total = (weights + cache) * (1 + OVERHEAD)

    return {
      summary: `About ${gib(total)} of GPU memory.`,
      items: [
        { title: `${gib(weights)} for the weights`, detail: `${parameters_billion} billion parameters at ${precision}` },
        {
          title: `${gib(cache)} for the key-value cache`,
          detail: `${gib(perRequest)} for each request of ${formatCount(context_tokens)} tokens`
        },
        { title: `${gib((weights + cache) * OVERHEAD)} of headroom`, detail: '10% for the runtime and buffers' },
        ...CARDS.map((size) => {
          const cards = Math.ceil(total / (size * GIB))
          return {
            title: `${formatCount(cards)} × ${size} GB card${cards === 1 ? '' : 's'}`,
            detail:
              cards === 1
                ? `Fits, with ${gib(size * GIB - total)} to spare`
                : 'Splitting a model across cards adds some overhead'
          }
        })
      ]
    }
  }
})
