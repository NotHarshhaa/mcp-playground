'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronDown, KeyRound, Plug, TriangleAlert } from 'lucide-react'
import { forgetServers, rememberServer, useRecentServers } from '@/lib/recent'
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

interface Opened {
  call?: SharedCall
  count: number
}

export function Playground() {
  const [mode, setMode] = useState<(typeof MODES)[number]['value']>('own')
  const [own, setOwn] = useState<Opened>({ count: 0 })
  const [other, setOther] = useState<Opened>({ count: 0 })
  const section = useRef<HTMLElement>(null)

  // Opens shared links, including ones pasted into a tab that is already on this page.
  useEffect(() => {
    const open = () => {
      const call = readShareLink(window.location.hash)
      if (!call) return
      const update = ({ count }: Opened) => ({ call, count: count + 1 })
      if (call.server) setOther(update)
      else setOwn(update)
      setMode(call.server ? 'other' : 'own')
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
      {/* Both stay mounted, so switching back finds the connection, input and results as they were. */}
      <div hidden={mode !== 'own'}>
        <Workbench key={own.count} url="/mcp" isOwnServer shared={own.call} />
      </div>
      <div hidden={mode !== 'other'}>
        <AnyServer key={other.count} shared={other.call} />
      </div>
    </section>
  )
}

/** A token sent over plain HTTP can be read on the way, unless it never leaves this computer. */
function isSafeForToken(address: string) {
  const { protocol, hostname } = new URL(address)
  return protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
}

function AnyServer({ shared }: { shared?: SharedCall }) {
  const [address, setAddress] = useState(shared?.server ?? '')
  const [token, setToken] = useState('')
  const [error, setError] = useState<string>()
  const [target, setTarget] = useState<{ url: string; token?: string; count: number }>()
  const recent = useRecentServers().filter((url) => !SAMPLES.some((sample) => sample.url === url))

  const connect = (url: string, accessToken?: string) => {
    setError(undefined)
    setAddress(url)
    setTarget((last) => ({ url, token: accessToken, count: (last?.count ?? 0) + 1 }))
  }
  // Picking a server from a list never sends it a token that was typed for another one.
  const pick = (url: string) => {
    setToken('')
    connect(url)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const url = address.trim()
    const accessToken = token.trim().replace(/^Bearer\s+/i, '')
    if (!URL.canParse(url)) return setError('This is not a valid address.')
    if (accessToken && !isSafeForToken(url)) {
      return setError('Use an https:// address with an access token, so nobody can read it on the way.')
    }
    connect(url, accessToken || undefined)
  }

  return (
    <>
      <form onSubmit={submit} className="mt-6 rounded-2xl bg-card p-5 sm:p-7">
        {shared?.server && !target && (
          <p className="mb-5 flex items-start gap-3 rounded-2xl bg-warning-container p-4 text-warning-container-foreground">
            <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
            <span className="min-w-0 wrap-anywhere">
              This link opens {shared.tool} on {new URL(shared.server).host}. Nothing has been sent yet. Connect only if
              you trust that server.
            </span>
          </p>
        )}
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
            onChange={(event) => {
              setError(undefined)
              setAddress(event.target.value)
            }}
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
        <details className="group mt-3">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full font-medium text-primary [&::-webkit-details-marker]:hidden">
            <KeyRound aria-hidden className="size-4.5" />
            Access token
            <ChevronDown aria-hidden className="size-4.5 transition-transform group-open:rotate-180" />
          </summary>
          <input
            type="password"
            value={token}
            onChange={(event) => {
              setError(undefined)
              setToken(event.target.value)
            }}
            pattern="[ -~]*"
            title="Letters, digits and symbols only"
            placeholder="Optional"
            aria-label="Access token"
            aria-describedby="server-token-hint"
            autoComplete="off"
            spellCheck={false}
            className="field mt-1 font-mono"
          />
          <p id="server-token-hint" className="mt-1.5 text-sm text-muted-foreground">
            Sent to this server as a bearer token. It is never saved, and stays out of shared links and curl commands.
          </p>
        </details>
        {error && (
          <p role="alert" className="mt-3 rounded-2xl bg-error-container px-4 py-3 text-error-container-foreground">
            {error}
          </p>
        )}
        <p id="server-url-hint" className="mt-3 max-w-[70ch] text-muted-foreground">
          Your browser talks to the server directly, so nothing passes through this site. It works with servers that use
          Streamable HTTP and allow calls from web pages. Only connect to servers you trust.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-1">Try one:</span>
          {SAMPLES.map(({ name, url }) => (
            <button key={url} type="button" onClick={() => pick(url)} className="button-tonal button min-h-11 px-5">
              {name}
            </button>
          ))}
        </div>
        {recent.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-1">Recent:</span>
            {recent.map((url) => (
              <button
                key={url}
                type="button"
                title={url}
                onClick={() => pick(url)}
                className="button-tonal button max-w-full min-h-11 px-5"
              >
                <span className="truncate">{url.replace(/^https?:\/\//, '')}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={forgetServers}
              className="min-h-11 rounded-full px-3 text-sm font-medium text-primary hover:underline"
            >
              Forget
            </button>
          </div>
        )}
      </form>
      {target && (
        <Workbench
          key={target.count}
          url={target.url}
          token={target.token}
          isOwnServer={false}
          shared={shared?.server === target.url ? shared : undefined}
          onReady={() => rememberServer(target.url)}
        />
      )}
    </>
  )
}
