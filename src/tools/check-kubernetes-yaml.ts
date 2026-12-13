import { parseAllDocuments } from 'yaml'
import { z } from 'zod'
import { defineTool, reviewReport, type ReportItem } from './types'

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)
const asObject = (value: unknown): Json => (isObject(value) ? value : {})
const asObjects = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : [])

/** API versions that current clusters no longer serve, and what replaced them. */
const REMOVED_APIS: Record<string, string> = {
  'extensions/v1beta1/Deployment': 'apps/v1',
  'extensions/v1beta1/DaemonSet': 'apps/v1',
  'extensions/v1beta1/Ingress': 'networking.k8s.io/v1',
  'networking.k8s.io/v1beta1/Ingress': 'networking.k8s.io/v1',
  'apps/v1beta1/Deployment': 'apps/v1',
  'apps/v1beta1/StatefulSet': 'apps/v1',
  'apps/v1beta2/Deployment': 'apps/v1',
  'apps/v1beta2/StatefulSet': 'apps/v1',
  'apps/v1beta2/DaemonSet': 'apps/v1',
  'batch/v1beta1/CronJob': 'batch/v1',
  'policy/v1beta1/PodDisruptionBudget': 'policy/v1',
  'autoscaling/v2beta1/HorizontalPodAutoscaler': 'autoscaling/v2',
  'autoscaling/v2beta2/HorizontalPodAutoscaler': 'autoscaling/v2'
}

const CONTROLLERS = ['Deployment', 'StatefulSet', 'DaemonSet', 'ReplicaSet']

function podSpec(kind: string, spec: Json): Json | undefined {
  if (kind === 'Pod') return spec
  if (kind === 'Job' || CONTROLLERS.includes(kind)) return asObject(asObject(spec.template).spec)
  if (kind === 'CronJob') {
    return asObject(asObject(asObject(asObject(spec.jobTemplate).spec).template).spec)
  }
}

function checkResource(resource: Json): ReportItem[] {
  const findings: ReportItem[] = []
  const kind = typeof resource.kind === 'string' ? resource.kind : ''
  const apiVersion = typeof resource.apiVersion === 'string' ? resource.apiVersion : ''
  const metadata = asObject(resource.metadata)
  const spec = asObject(resource.spec)
  const label = `${kind || 'Resource'}${metadata.name ? ` ${metadata.name}` : ''}`
  const add = (tone: ReportItem['tone'], title: string, detail: string) =>
    findings.push({ tone, title: `${label}: ${title}`, detail })

  const required = { apiVersion, kind, 'metadata.name': metadata.name ?? metadata.generateName }
  for (const [field, value] of Object.entries(required)) {
    if (!value) add('error', `${field} is missing`, 'Kubernetes rejects resources without it.')
  }

  const replacement = REMOVED_APIS[`${apiVersion}/${kind}`]
  if (replacement) {
    add('error', `${apiVersion} has been removed`, `Current clusters need apiVersion: ${replacement}.`)
  }

  if (CONTROLLERS.includes(kind)) {
    const selector = asObject(asObject(spec.selector).matchLabels)
    const labels = asObject(asObject(asObject(spec.template).metadata).labels)
    if (!isObject(spec.selector)) {
      add('error', 'spec.selector is missing', 'The controller needs it to find its pods.')
    } else if (Object.entries(selector).some(([key, value]) => labels[key] !== value)) {
      add(
        'error',
        'selector does not match the pod labels',
        'Every matchLabels entry must also be in the pod template labels.'
      )
    }
  }
  if (kind === 'Deployment' && (spec.replicas === undefined || spec.replicas === 1)) {
    add('info', 'runs a single replica', 'Use two or more if it must stay up while a node drains.')
  }

  const pod = podSpec(kind, spec)
  if (!pod) return findings

  for (const field of ['hostNetwork', 'hostPID', 'hostIPC']) {
    if (pod[field] === true)
      add('warning', `${field} is on`, 'The pod shares this with the node, which weakens isolation.')
  }
  if (asObjects(pod.volumes).some((volume) => volume.hostPath)) {
    add('warning', 'mounts a hostPath volume', 'It exposes the node file system to the pod.')
  }

  const containers = asObjects(pod.containers)
  if (containers.length === 0) add('error', 'has no containers', 'Add at least one entry under containers.')
  const podSecurity = asObject(pod.securityContext)
  const longRunning = kind !== 'Job' && kind !== 'CronJob'

  for (const container of [...containers, ...asObjects(pod.initContainers)]) {
    const name = `container ${container.name ?? '(unnamed)'}`
    const image = typeof container.image === 'string' ? container.image : ''
    const tag = image.split('/').pop()!.split(':')[1]
    const security = asObject(container.securityContext)
    const resources = asObject(container.resources)

    if (!image) {
      add('error', `${name} has no image`, 'Set the image field.')
    } else if (!image.includes('@sha256:') && (!tag || tag === 'latest')) {
      add('warning', `${name} uses an unpinned image`, `${image} can change under you. Use a version tag or a digest.`)
    }
    if (security.privileged === true) {
      add('error', `${name} is privileged`, 'It has almost full access to the node.')
    }
    if ((security.runAsNonRoot ?? podSecurity.runAsNonRoot) !== true) {
      add('warning', `${name} may run as root`, 'Set securityContext.runAsNonRoot: true.')
    }
    if (security.allowPrivilegeEscalation !== false && security.privileged !== true) {
      add('info', `${name} allows privilege escalation`, 'Set securityContext.allowPrivilegeEscalation: false.')
    }
    if (!isObject(resources.requests)) {
      add(
        'warning',
        `${name} has no resource requests`,
        'The scheduler cannot place it sensibly without CPU and memory requests.'
      )
    }
    if (!asObject(resources.limits).memory) {
      add('warning', `${name} has no memory limit`, 'A leak can take down other pods on the node.')
    }
    for (const variable of asObjects(container.env)) {
      if (/password|passwd|secret|token|api_?key/i.test(String(variable.name)) && variable.value) {
        add(
          'error',
          `${name} has a secret in plain text`,
          `Move ${variable.name} into a Secret and use valueFrom.secretKeyRef.`
        )
      }
    }
    if (longRunning && containers.includes(container)) {
      if (!container.readinessProbe) {
        add('warning', `${name} has no readiness probe`, 'Traffic can arrive before it is ready.')
      }
      if (!container.livenessProbe) {
        add('info', `${name} has no liveness probe`, 'Kubernetes will not restart it if it hangs.')
      }
    }
  }
  return findings
}

export function checkManifest(manifest: string): ReportItem[] {
  const findings: ReportItem[] = []
  let resources = 0

  for (const document of parseAllDocuments(manifest)) {
    if (document.errors.length) {
      resources++
      for (const error of document.errors.slice(0, 5)) {
        const line = error.linePos?.[0].line
        findings.push({
          tone: 'error',
          title: `YAML error${line ? ` on line ${line}` : ''}`,
          detail: error.message.split('\n')[0]!.replace(/ at line \d+, column \d+:?$/, '')
        })
      }
      continue
    }
    const value: unknown = document.toJS()
    if (value === null || value === undefined) continue
    if (!isObject(value)) throw new Error('This is valid YAML, but not a Kubernetes resource.')
    for (const resource of value.kind === 'List' ? asObjects(value.items) : [value]) {
      resources++
      findings.push(...checkResource(resource))
    }
  }
  if (resources === 0) throw new Error('No Kubernetes resources found in this YAML.')
  return findings
}

const EXAMPLE = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: checkout
spec:
  replicas: 1
  selector:
    matchLabels:
      app: checkout
  template:
    metadata:
      labels:
        app: checkout-api
    spec:
      containers:
        - name: api
          image: ghcr.io/example/checkout:latest
          env:
            - name: DB_PASSWORD
              value: hunter2`

export const checkKubernetesYaml = defineTool({
  name: 'check_kubernetes_yaml',
  title: 'Check Kubernetes YAML',
  description:
    'Review Kubernetes manifests for broken selectors, removed APIs, missing limits and probes, and unsafe security settings. Nothing is sent to a cluster.',
  input: z.object({
    manifest: z
      .string()
      .min(1)
      .max(20_000)
      .meta({ title: 'Manifest', description: 'One or more resources, separated by ---.', examples: [EXAMPLE] })
  }),
  run: ({ manifest }) => reviewReport(checkManifest(manifest), 'No problems found by these checks.')
})
