import { z } from 'zod'
import { defineTool, reviewReport, type ReportItem } from './types'

interface Instruction {
  line: number
  name: string
  args: string
}

/** Joins continued lines, and skips comments and heredoc bodies. */
function parse(source: string): Instruction[] {
  const instructions: Instruction[] = []
  const lines = source.split(/\r?\n/)

  for (let index = 0; index < lines.length; index++) {
    const line = index + 1
    let text = lines[index]!.trim()
    if (!text || text.startsWith('#')) continue

    while (text.endsWith('\\') && index + 1 < lines.length) {
      const next = lines[++index]!.trim()
      if (next && !next.startsWith('#')) text = `${text.slice(0, -1).trimEnd()} ${next}`
    }
    const heredoc = /^(?:RUN|COPY|ADD)\b.*<<-?\s*["']?(\w+)["']?/i.exec(text)?.[1]
    if (heredoc) {
      const end = lines.findIndex((body, at) => at > index && body.trim() === heredoc)
      index = end === -1 ? lines.length : end
    }
    const [name = '', ...rest] = text.split(/\s+/)
    instructions.push({ line, name: name.toUpperCase(), args: rest.join(' ') })
  }
  return instructions
}

const INSTALLS_DEPENDENCIES =
  /\b(npm (ci|i|install)|pnpm (i|install)|yarn install|pip3? install|poetry install|uv sync|go mod download|bundle install|composer install)\b/

export function reviewDockerfileSource(source: string): ReportItem[] {
  const instructions = parse(source)
  const findings: ReportItem[] = []
  const add = (tone: ReportItem['tone'], title: string, detail: string) => findings.push({ tone, title, detail })

  if (!instructions.some(({ name }) => name === 'FROM')) {
    throw new Error('No FROM instruction found, so this does not look like a Dockerfile.')
  }

  const stages = new Set<string>()
  let user = ''
  let copiedEverythingAt = 0

  for (const { line, name, args } of instructions) {
    switch (name) {
      case 'FROM': {
        const [image = '', , alias] = args.replace(/--platform=\S+\s*/, '').split(/\s+/)
        const tag = image.split('/').pop()!.split(':')[1]
        const pinned = image.includes('@sha256:') || image.includes('$') || image === 'scratch' || stages.has(image)
        if (!pinned && (!tag || tag === 'latest')) {
          add(
            'warning',
            `Line ${line}: pin the base image`,
            `${image} can change between builds. Use a version tag or a digest.`
          )
        }
        if (alias) stages.add(alias)
        user = ''
        copiedEverythingAt = 0
        break
      }
      case 'USER':
        user = args
        break
      case 'ADD':
        if (!/\.(tar|tgz|tar\.\w+)\b|https?:|git@|<</.test(args)) {
          add(
            'info',
            `Line ${line}: use COPY instead of ADD`,
            'ADD also unpacks archives and fetches URLs, which is rarely intended.'
          )
        }
        break
      case 'COPY':
        if (/^(--\S+\s+)*\.\/?\s/.test(args) && !args.includes('--from=')) copiedEverythingAt ||= line
        break
      case 'ENV':
      case 'ARG':
        if (/(password|passwd|secret|token|api_?key|private_?key)\w*[= ]\s*[^\s$]/i.test(args)) {
          add(
            'error',
            `Line ${line}: secret stored in the image`,
            `${name} values stay readable in the image history. Use a build secret, or inject it at run time.`
          )
        }
        break
      case 'EXPOSE':
        if (/(^|\s)22(\/tcp)?(\s|$)/.test(args)) {
          add(
            'warning',
            `Line ${line}: SSH port exposed`,
            'Use docker exec or kubectl exec instead of running SSH in a container.'
          )
        }
        break
      case 'CMD':
      case 'ENTRYPOINT':
        if (!args.startsWith('[')) {
          add(
            'info',
            `Line ${line}: use the exec form for ${name}`,
            'Write it as a JSON array so the process receives stop signals directly.'
          )
        }
        break
      case 'RUN':
        if (/\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z)?sh\b/.test(args)) {
          add(
            'warning',
            `Line ${line}: remote script piped into a shell`,
            'Download it, verify a checksum, then run it.'
          )
        }
        if (/\bsudo\b/.test(args)) {
          add('info', `Line ${line}: sudo is not needed`, 'Builds already run as root unless USER changed it.')
        }
        if (/\bapt(-get)?\b.*\binstall\b/.test(args)) {
          if (!/\s(-y|-qy|-yq|-qqy|--yes|--assume-yes)\b/.test(args)) {
            add('error', `Line ${line}: apt install waits for an answer`, 'Add -y, or the build stops at the prompt.')
          }
          if (!args.includes('--no-install-recommends')) {
            add(
              'info',
              `Line ${line}: skip recommended packages`,
              'Add --no-install-recommends to keep the image smaller.'
            )
          }
          if (!args.includes('/var/lib/apt/lists')) {
            add('info', `Line ${line}: clean the apt cache`, 'Remove /var/lib/apt/lists/* in the same RUN.')
          }
        } else if (/\bapt(-get)?\s+update\b/.test(args)) {
          add(
            'warning',
            `Line ${line}: apt update on its own`,
            'A cached update leads to stale packages. Combine it with the install.'
          )
        }
        if (copiedEverythingAt && INSTALLS_DEPENDENCIES.test(args)) {
          add(
            'warning',
            `Line ${copiedEverythingAt}: source copied before dependencies are installed`,
            'Every code change reinstalls them. Copy the lock file and install first.'
          )
          copiedEverythingAt = 0
        }
        break
    }
  }

  if (!user || /^(root|0)(:|$)/.test(user)) {
    add(
      'warning',
      'Container runs as root',
      'Add a USER instruction to the final stage, unless the base image already sets one.'
    )
  }
  return findings
}

export const reviewDockerfile = defineTool({
  name: 'review_dockerfile',
  title: 'Review a Dockerfile',
  description:
    'Check a Dockerfile for security, caching and image-size problems: unpinned images, root users, secrets, cache misuse and more. Nothing is built or run.',
  input: z.object({
    dockerfile: z
      .string()
      .min(1)
      .max(20_000)
      .meta({
        title: 'Dockerfile',
        description: 'The full contents of the file.',
        examples: [
          'FROM node:latest\nWORKDIR /app\nENV API_TOKEN=abc123\nCOPY . .\nRUN npm install\nEXPOSE 3000\nCMD npm start'
        ]
      })
  }),
  run: ({ dockerfile }) => reviewReport(reviewDockerfileSource(dockerfile), 'No problems found by these checks.')
})
