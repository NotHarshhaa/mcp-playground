'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Plug } from 'lucide-react'
import { readShareLink, type SharedCall } from '@/lib/share'
import { ButtonGroup } from './button-group'
import { Workbench } from './workbench'

const MODES = [
  { value: 'own', label: 'My server' },
  { value: 'other', label: 'Any server' }
] as const

/** Public servers that need no sign-in and accept calls from web pages. */
const SAMPLES = [
  { name: 'Microsoft Learn', url: 'https://learn.microsoft.com/api/mcp' },
  { name: 'DeepWiki', url: 'https://mcp.deepwiki.com/mcp' }
]

export function Playground() {
  const [mode, setMode] = useState<(typeof MODES)[number]['value']>('own')
  const [opened, setOpened] = useState<{ call?: SharedCall; count: number }>({ count: 0 })
  const section = useRef<HTMLElement>(null)

  // Opens shared links, including ones pasted into a tab that is already on this page.
  useEffect(() => {
    const open = () => {
      const call = readShareLink(window.location.hash)
      if (!call) return
      setMode('own')
      setOpened(({ count }) => ({ call, count: count + 1 }))
      section.current?.scrollIntoView()
    }
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])

  return (
    <section ref={section} id="playground" aria-labelledby="playground-title" className="scroll-mt-20">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <h2 id="playground-title" className="text-3xl font-semibold sm:text-4xl">
          {mode === 'own' ? 'Pick a tool and run it' : 'Test any MCP server'}
        </h2>
        <ButtonGroup label="Server" options={MODES} value={mode} onChange={setMode} />
      </div>
      {mode === 'own' ? <Workbench key={opened.count} url="/mcp" isOwnServer shared={opened.call} /> : <AnyServer />}
    </section>
  )
}

function AnyServer() {
  const [address, setAddress] = useState('')
  const [target, setTarget] = useState<{ url: string; count: number }>()

  const connect = (url: string) => {
    setAddress(url)
    setTarget((last) => ({ url, count: (last?.count ?? 0) + 1 }))
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    connect(address.trim())
  }

  return (
    <>
      <form onSubmit={submit} className="mt-6 rounded-2xl bg-card p-5 sm:p-7">
        <label htmlFor="server-url" className="block font-medium">
          Server address
        </label>
        <div className="mt-1.5 flex gap-2 max-sm:flex-col">
          <input
            id="server-url"
            type="url"
            required
            pattern="https?://.+"
            title="An address that starts with http:// or https://"
            placeholder="https://example.com/mcp"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            aria-describedby="server-url-hint"
            autoComplete="off"
            spellCheck={false}
            className="field"
          />
          <button type="submit" className="button min-h-14 rounded-[1.75rem]">
            <Plug aria-hidden />
            Connect
          </button>
        </div>
        <p id="server-url-hint" className="mt-3 max-w-[70ch] text-muted-foreground">
          Your browser talks to the server directly, so nothing passes through this site. It works with servers that use
          Streamable HTTP, need no sign-in and allow calls from web pages. Only connect to servers you trust.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-1">Try one:</span>
          {SAMPLES.map(({ name, url }) => (
            <button key={url} type="button" onClick={() => connect(url)} className="button-tonal button min-h-11 px-5">
              {name}
            </button>
          ))}
        </div>
      </form>
      {target && <Workbench key={target.count} url={target.url} isOwnServer={false} />}
    </>
  )
}
