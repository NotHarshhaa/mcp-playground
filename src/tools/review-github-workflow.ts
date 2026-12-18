import { z } from 'zod'
import { defineTool, reviewReport, type ReportItem } from './types'
import { asObject, asObjects, isObject, parseYaml, type Json } from './yaml'

/** Event fields that anyone opening an issue or pull request controls. */
const UNTRUSTED_INPUT =
  /\$\{\{[^}]*\b(github\.head_ref|github\.event\.[\w.*[\]]*(title|body|message|head\.ref|head\.label|page_name|author\.name|author\.email))\b[^}]*\}\}/

const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value])

function checkAction(uses: string, where: string): ReportItem[] {
  if (uses.startsWith('./') || uses.startsWith('docker://')) return []
  const [action = '', ref] = uses.split('@')
  if (!ref) return [{ tone: 'error', title: `${where}: ${action} has no version`, detail: 'Add one after an @ sign.' }]
  if (/^[0-9a-f]{40}$/.test(ref)) return []
  if (/^(main|master|develop|latest)$/.test(ref)) {
    return [
      {
        tone: 'warning',
        title: `${where}: ${action} follows a branch`,
        detail: `@${ref} can change at any time. Pin a commit.`
      }
    ]
  }
  if (/^(actions|github)\//.test(action)) return []
  return [
    {
      tone: 'warning',
      title: `${where}: pin ${action} to a commit`,
      detail: `The tag ${ref} can be moved to different code. Use the full commit SHA for third-party actions.`
    }
  ]
}

function checkSteps(steps: Json[], job: string, runsOnForks: boolean): ReportItem[] {
  return steps.flatMap((step, index) => {
    const where = `${job}, step ${index + 1}`
    const run = typeof step.run === 'string' ? step.run : ''
    const uses = typeof step.uses === 'string' ? step.uses : ''
    const findings: ReportItem[] = []

    if (!run && !uses)
      findings.push({ tone: 'error', title: `${where}: nothing to do`, detail: 'A step needs run or uses.' })
    if (run && uses)
      findings.push({ tone: 'error', title: `${where}: both run and uses`, detail: 'Split it into two steps.' })
    if (uses) findings.push(...checkAction(uses, where))

    const script = uses.startsWith('actions/github-script') ? String(asObject(step.with).script ?? '') : run
    if (UNTRUSTED_INPUT.test(script)) {
      findings.push({
        tone: 'error',
        title: `${where}: script injection`,
        detail: 'It pastes text an outsider controls into a script. Pass it through env and quote the variable.'
      })
    }
    if (/::(set-output|save-state|set-env|add-path)\b/.test(run)) {
      findings.push({
        tone: 'warning',
        title: `${where}: retired workflow command`,
        detail: 'Write to $GITHUB_OUTPUT, $GITHUB_STATE, $GITHUB_ENV or $GITHUB_PATH instead.'
      })
    }
    if (runsOnForks && uses.startsWith('actions/checkout') && /head/.test(String(asObject(step.with).ref ?? ''))) {
      findings.push({
        tone: 'error',
        title: `${where}: runs untrusted code with your secrets`,
        detail: 'pull_request_target has access to secrets, so never check out the pull request branch in it.'
      })
    }
    return findings
  })
}

export function checkWorkflow(source: string): ReportItem[] {
  const { values, errors } = parseYaml(source)
  if (errors.length) return errors
  const workflow = values[0]
  if (!isObject(workflow) || !(workflow.jobs || workflow.on)) {
    throw new Error('This does not look like a GitHub Actions workflow. It needs "on" and "jobs".')
  }

  const findings: ReportItem[] = []
  const add = (tone: ReportItem['tone'], title: string, detail: string) => findings.push({ tone, title, detail })
  const jobs = asObject(workflow.jobs)
  const events = isObject(workflow.on) ? Object.keys(workflow.on) : asList(workflow.on)

  if (events.length === 0) add('error', 'No trigger', 'Add an "on" section, or the workflow never starts.')
  if (Object.keys(jobs).length === 0) add('error', 'No jobs', 'Add at least one job.')
  if (workflow.permissions === 'write-all') {
    add('warning', 'Token can write to everything', 'List only the permissions this workflow needs.')
  }

  for (const [name, value] of Object.entries(jobs)) {
    const job = asObject(value)
    const reusable = typeof job.uses === 'string'
    if (!workflow.permissions && !job.permissions) {
      add(
        'warning',
        `${name}: token permissions are not set`,
        'It gets the repository default, which may allow writes. Start with contents: read.'
      )
    }
    if (job.permissions === 'write-all') {
      add('warning', `${name}: token can write to everything`, 'List only the permissions this job needs.')
    }
    for (const need of asList(job.needs)) {
      if (!Object.hasOwn(jobs, String(need))) {
        add('error', `${name}: needs a job that does not exist`, `There is no job called ${need}.`)
      }
    }
    if (reusable) {
      findings.push(...checkAction(String(job.uses), name))
      continue
    }
    if (!job['runs-on']) add('error', `${name}: no runner`, 'Set runs-on.')
    if (!job['timeout-minutes']) {
      add('info', `${name}: no time limit`, 'A stuck job runs for up to six hours. Set timeout-minutes.')
    }
    const steps = asObjects(job.steps)
    if (steps.length === 0) add('error', `${name}: no steps`, 'Add at least one step.')
    findings.push(...checkSteps(steps, name, events.includes('pull_request_target')))
  }
  return findings
}

const EXAMPLE = `name: Greet
on: pull_request_target
jobs:
  greet:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
        with:
          ref: \${{ github.event.pull_request.head.sha }}
      - run: echo "Thanks for \${{ github.event.pull_request.title }}"
      - uses: some-org/notify@v2`

export const reviewGithubWorkflow = defineTool({
  name: 'review_github_workflow',
  title: 'Review a GitHub workflow',
  description:
    'Check a GitHub Actions workflow for script injection, unsafe triggers, unpinned actions, loose token permissions and broken jobs. Nothing is run.',
  input: z.object({
    workflow: z
      .string()
      .min(1)
      .max(20_000)
      .meta({ title: 'Workflow file', description: 'One YAML file from .github/workflows.', examples: [EXAMPLE] })
  }),
  run: ({ workflow }) => reviewReport(checkWorkflow(workflow), 'No problems found by these checks.')
})
