import { describe, expect, it } from 'vitest'
import { curlCommand, readShareLink, shareLink } from './share'

describe('share links', () => {
  it('survives a round trip with awkward characters', () => {
    const call = { tool: 'review_dockerfile', args: { dockerfile: 'FROM a:1\nRUN echo "50% & +#é"', n: 2 } }
    expect(readShareLink(new URL(shareLink(call)).hash)).toEqual(call)
  })

  it('ignores ordinary anchors and broken input', () => {
    expect(readShareLink('#connect')).toBeUndefined()
    expect(readShareLink('#tool=x&args={')).toEqual({ tool: 'x', args: {} })
    expect(readShareLink('#tool=x&args=[1]')).toEqual({ tool: 'x', args: {} })
  })

  it('escapes single quotes for the shell', () => {
    expect(curlCommand({ tool: 'x', args: { a: "it's" } })).toContain(`it'\\''s`)
  })

  it('targets a custom server URL when provided', () => {
    expect(curlCommand({ tool: 'x', args: {} }, 'https://other.example/mcp')).toContain(
      'curl -s https://other.example/mcp'
    )
  })
})
