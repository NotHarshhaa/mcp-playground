import Image from 'next/image'
import { BotMessageSquare, Server, Wrench } from 'lucide-react'
import { Connect } from '@/components/connect'
import { CopyButton } from '@/components/copy-button'
import { Playground } from '@/components/playground'
import { ThemeToggle } from '@/components/theme-toggle'
import { MCP_URL, RATE_LIMIT_PER_MINUTE } from '@/lib/site'
import { TOOLS } from '@/tools'

const FACTS = [
  { title: 'Read-only', detail: 'Tools check and calculate. None of them can change anything.' },
  { title: 'No sign-in', detail: 'There are no accounts or keys to set up.' },
  { title: 'Nothing is kept', detail: 'Your input is used to answer the request and is not stored.' },
  { title: 'Fair use', detail: `Up to ${RATE_LIMIT_PER_MINUTE} requests a minute for each visitor.` }
]

const STEPS = [
  { icon: BotMessageSquare, title: 'You ask your assistant', detail: 'In plain language' },
  { icon: Server, title: 'It calls this server', detail: 'Over MCP, with the right inputs' },
  { icon: Wrench, title: 'A tool does the work', detail: 'And the assistant explains the answer' }
]

const PROMPTS = [
  'Check this Deployment for anything that would fail in production.',
  'Is this GitHub Actions workflow safe to merge?',
  'When does the cron job 0 */6 * * 1-5 run next in India?',
  'Which of Harshhaa’s projects deal with RAG?'
]

const SITES = [
  { label: 'Portfolio', url: 'https://harshhaareddy.com' },
  { label: 'CV', url: 'https://cv.harshhaareddy.com' },
  { label: 'Blog', url: 'https://blog.harshhaareddy.com' },
  { label: 'Links', url: 'https://links.harshhaareddy.com' }
]

const navClass =
  'inline-flex h-11 items-center rounded-full px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'

export default function Page() {
  return (
    <>
      <header className="sticky top-0 z-50 bg-background/85 backdrop-blur-md">
        <div className="site-shell flex h-16 items-center justify-between gap-4">
          <a href="#top" className="flex min-h-11 items-center gap-2.5 font-heading text-lg font-semibold">
            <Image src="/logo.svg" alt="" width={28} height={28} priority className="size-7" />
            MCP Playground
          </a>
          <div className="flex items-center gap-1">
            <nav aria-label="Primary" className="flex max-sm:hidden">
              <a href="#playground" className={navClass}>
                Tools
              </a>
              <a href="#connect" className={navClass}>
                Connect
              </a>
              <a href="https://harshhaareddy.com" className={navClass}>
                Portfolio
              </a>
            </nav>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="top" className="site-shell scroll-mt-16 space-y-14 pt-2 pb-14 sm:space-y-20">
        <section className="panel grid gap-10 rounded-3xl p-6 sm:p-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center lg:gap-14 lg:p-14">
          <div className="min-w-0">
            <h1 className="max-w-[18ch] text-4xl leading-[1.05] font-semibold sm:text-6xl">
              Try my MCP server in your browser
            </h1>
            <p className="mt-5 max-w-[58ch] text-lg text-muted-foreground">
              MCP, the Model Context Protocol, is how AI assistants use outside tools. This is a real server with{' '}
              {TOOLS.length} of them for DevOps and AI work. Run one here, connect your own assistant, or test a server
              of yours.
            </p>
            <div className="mt-8 flex max-w-2xl items-center gap-2 rounded-3xl bg-card p-2 pl-4 max-sm:flex-col max-sm:items-stretch max-sm:p-4">
              <span className="inline-flex w-fit shrink-0 items-center rounded-full bg-tonal px-2.5 py-1 font-mono text-xs font-medium text-tonal-foreground lg:max-xl:hidden">
                HTTP
              </span>
              <code className="min-w-0 flex-1 wrap-anywhere text-sm max-sm:pb-2">{MCP_URL}</code>
              <CopyButton getText={MCP_URL} />
            </div>
          </div>
          <ol aria-label="How it works" className="group-list">
            {STEPS.map(({ icon: Icon, title, detail }) => (
              <li key={title} className="flex items-center gap-4 p-4">
                <span className="flex size-13 shrink-0 items-center justify-center bg-primary text-primary-foreground shape-cookie">
                  <Icon aria-hidden className="size-6" />
                </span>
                <div>
                  <p className="text-lg leading-snug font-medium">{title}</p>
                  <p className="text-muted-foreground">{detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <Playground />

        <section id="connect" aria-labelledby="connect-title" className="scroll-mt-20">
          <h2 id="connect-title" className="text-3xl font-semibold sm:text-4xl">
            Connect your own assistant
          </h2>
          <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
            <Connect />
            <div className="panel rounded-2xl p-5 sm:p-7">
              <h3 className="text-xl font-semibold">Then ask it something</h3>
              <ul className="group-list mt-4">
                {PROMPTS.map((prompt) => (
                  <li key={prompt} className="flex items-center justify-between gap-3 p-4">
                    {prompt}
                    <CopyButton getText={prompt} className="button-tonal min-h-9 px-3.5 text-xs" />
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <dl className="mt-4 grid gap-4 tone-cycle sm:grid-cols-2 lg:grid-cols-4">
            {FACTS.map(({ title, detail }) => (
              <div key={title} className="p-6">
                <dt className="text-xl font-semibold">{title}</dt>
                <dd className="mt-1.5">{detail}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="site-shell">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border py-6 text-muted-foreground">
          <p>Built by Harshhaa Vardhan Reddy</p>
          <ul className="flex flex-wrap gap-x-5">
            {SITES.map(({ label, url }) => (
              <li key={url}>
                <a href={url} className="inline-flex min-h-11 items-center hover:text-foreground hover:underline">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </footer>
    </>
  )
}
