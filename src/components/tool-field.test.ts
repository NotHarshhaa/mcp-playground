import { describe, expect, it } from 'vitest'
import type { RemoteTool } from '@/lib/mcp-client'
import { initialValues, toArguments } from './tool-field'

const sampleTool: RemoteTool = {
  name: 'test_tool',
  inputSchema: {
    properties: {
      count: { type: 'integer', title: 'Count', examples: [3] },
      ratio: { type: 'number', title: 'Ratio', default: 0.5 },
      enabled: { type: 'boolean', title: 'Enabled', default: true },
      tags: { type: 'array', title: 'Tags', examples: [['a', 'b']] }
    },
    required: ['count']
  }
}

describe('tool-field', () => {
  it('populates initial values from examples and defaults', () => {
    expect(initialValues(sampleTool)).toEqual({
      count: '3',
      ratio: '0.5',
      enabled: 'true',
      tags: '[\n  "a",\n  "b"\n]'
    })
  })

  it('converts valid string values to typed arguments', () => {
    expect(
      toArguments(sampleTool, {
        count: '5',
        ratio: '1.25',
        enabled: 'false',
        tags: '["x"]'
      })
    ).toEqual({
      count: 5,
      ratio: 1.25,
      enabled: false,
      tags: ['x']
    })
  })

  it('rejects non-numeric, non-integer, and invalid JSON values', () => {
    expect(() => toArguments(sampleTool, { count: 'abc' })).toThrow('"Count" must be a valid number.')
    expect(() => toArguments(sampleTool, { count: '1.5' })).toThrow('"Count" must be a whole number.')
    expect(() => toArguments(sampleTool, { ratio: 'NaN' })).toThrow('"Ratio" must be a valid number.')
    expect(() => toArguments(sampleTool, { count: '1', tags: '{bad' })).toThrow('"Tags" must be valid JSON')
  })
})
