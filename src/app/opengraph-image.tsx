import { ImageResponse } from 'next/og'

export const alt = 'MCP Playground by Harshhaa Vardhan Reddy'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpengraphImage() {
  return new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', padding: 40, background: '#e8f1f2' }}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: '100%',
          padding: 64,
          borderRadius: 56,
          background: '#b4e9ef',
          color: '#002023'
        }}
      >
        <div style={{ display: 'flex', fontSize: 34, color: '#17474d' }}>Harshhaa Vardhan Reddy</div>
        <div style={{ display: 'flex', fontSize: 92, lineHeight: 1.05, letterSpacing: -2 }}>
          Try my MCP server in your browser
        </div>
        <div
          style={{
            display: 'flex',
            alignSelf: 'flex-start',
            padding: '18px 36px',
            borderRadius: 999,
            background: '#004f56',
            color: '#ffffff',
            fontSize: 34
          }}
        >
          mcp.harshhaareddy.com
        </div>
      </div>
    </div>,
    size
  )
}
