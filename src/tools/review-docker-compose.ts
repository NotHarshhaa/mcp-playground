import { z } from 'zod'
import { isPlainSecret, isUnpinnedImage } from './checks'
import { defineTool, reviewReport, type ReportItem } from './types'
import { asObject, isObject, parseYaml, type Json } from './yaml'

/** Ports of data stores that rarely belong on every network interface. */
const DATA_STORES: Record<string, string> = {
  1433: 'SQL Server',
  3306: 'MySQL',
  5432: 'PostgreSQL',
  6379: 'Redis',
  9200: 'Elasticsearch',
  11211: 'Memcached',
  27017: 'MongoDB'
}

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
/** Many Compose settings are either a list of names or a map keyed by name. */
const namesOf = (value: unknown) => (isObject(value) ? Object.keys(value) : asArray(value).map(String))

function environmentOf(value: unknown): [string, unknown][] {
  if (isObject(value)) return Object.entries(value)
  return asArray(value).map((entry) => {
    const [name = '', ...rest] = String(entry).split('=')
    return [name, rest.join('=')]
  })
}

interface Port {
  ip: string
  host: string
  container: string
  protocol: string
}

/** Reads the short and long forms. Ports without a fixed host port cannot clash, so they are skipped. */
function portsOf(value: unknown): Port[] {
  return asArray(value).flatMap((entry) => {
    if (isObject(entry)) {
      const { published, target, host_ip: ip, protocol } = entry
      if (published === undefined) return []
      return [
        { ip: String(ip ?? ''), host: String(published), container: String(target), protocol: String(protocol ?? 'tcp') }
      ]
    }
    const match = /^(?:(.+):)?(\d+(?:-\d+)?):(\d+(?:-\d+)?)(?:\/(\w+))?$/.exec(String(entry))
    return match ? [{ ip: match[1] ?? '', host: match[2]!, container: match[3]!, protocol: match[4] ?? 'tcp' }] : []
  })
}

const isEveryInterface = (ip: string) => ['', '0.0.0.0', '[::]', '::'].includes(ip)

function volumesOf(value: unknown) {
  return asArray(value).map((entry) => {
    if (isObject(entry)) return { source: String(entry.source ?? ''), named: entry.type === 'volume' && !!entry.source }
    const text = String(entry)
    const source = text.includes(':') ? text.split(':')[0]! : ''
    // One letter is a Windows drive. Paths and variables are not volume names either.
    return { source, named: /^[A-Za-z0-9][\w.-]+$/.test(source) }
  })
}

export function checkCompose(source: string): ReportItem[] {
  const { values, errors } = parseYaml(source, { merge: true })
  if (errors.length) return errors
  const file = values[0]
  if (!isObject(file) || !isObject(file.services)) {
    throw new Error('This does not look like a Compose file. It needs a "services" section.')
  }

  const findings: ReportItem[] = []
  const add = (tone: ReportItem['tone'], title: string, detail: string) => findings.push({ tone, title, detail })
  const services = file.services
  // Included files can define anything this one refers to.
  const isComplete = !file.include
  const takenPorts = new Map<string, string>()

  if (file.version !== undefined) {
    add('info', 'version is obsolete', 'Docker Compose ignores it and prints a warning. Remove the line.')
  }
  if (Object.keys(services).length === 0) add('error', 'No services', 'Add at least one service.')

  for (const [name, value] of Object.entries(services)) {
    const service: Json = asObject(value)
    const report = (tone: ReportItem['tone'], title: string, detail: string) => add(tone, `${name}: ${title}`, detail)
    const image = typeof service.image === 'string' ? service.image : ''
    const inherits = service.extends !== undefined

    if (!image && !service.build && !inherits) {
      report('error', 'no image or build', 'Compose needs one of them to start the service.')
    } else if (image && !service.build && !image.includes('$') && isUnpinnedImage(image)) {
      report('warning', 'unpinned image', `${image} can change under you. Use a version tag or a digest.`)
    }

    if (service.privileged === true) report('error', 'privileged', 'It has almost full access to the host.')
    for (const field of ['network_mode', 'pid', 'ipc']) {
      if (service[field] === 'host') {
        report('warning', `${field} is host`, 'The service shares this with the host, which weakens isolation.')
      }
    }

    for (const [variable, setting] of environmentOf(service.environment)) {
      if (isPlainSecret(variable, setting)) {
        report('error', 'secret in plain text', `Move ${variable} into secrets or an env file that stays out of Git.`)
      }
    }

    for (const { ip, host, container, protocol } of portsOf(service.ports)) {
      const key = `${isEveryInterface(ip) ? '*' : ip}:${host}/${protocol}`
      const other = takenPorts.get(key)
      if (other) report('error', `port ${host} is already taken`, `${other} publishes the same host port.`)
      else takenPorts.set(key, name)
      if (DATA_STORES[container] && isEveryInterface(ip)) {
        report(
          'warning',
          `${DATA_STORES[container]} is open to the network`,
          `Use 127.0.0.1:${host}:${container}, or drop the port if only other services need it.`
        )
      }
    }

    for (const { source: volume, named } of volumesOf(service.volumes)) {
      if (volume.endsWith('docker.sock')) {
        report('error', 'mounts the Docker socket', 'Anything in the container can control the host through it.')
      } else if (named && isComplete && !Object.hasOwn(asObject(file.volumes), volume)) {
        report('error', `volume ${volume} is not defined`, 'Add it to the top-level volumes section.')
      }
    }
    for (const network of namesOf(service.networks)) {
      if (network !== 'default' && isComplete && !Object.hasOwn(asObject(file.networks), network)) {
        report('error', `network ${network} is not defined`, 'Add it to the top-level networks section.')
      }
    }

    for (const dependency of namesOf(service.depends_on)) {
      const options = asObject(asObject(service.depends_on)[dependency])
      if (!Object.hasOwn(services, dependency)) {
        if (isComplete && options.required !== false) {
          report('error', 'depends on a service that does not exist', `There is no service called ${dependency}.`)
        }
      } else if (options.condition === 'service_healthy' && !asObject(services[dependency]).healthcheck) {
        report(
          'warning',
          `waits for ${dependency} to be healthy`,
          `${dependency} has no healthcheck here, so this fails unless its image defines one.`
        )
      }
    }

    if (!service.restart && !asObject(service.deploy).restart_policy && !inherits) {
      report('info', 'no restart policy', 'It stays down after a crash or reboot. Try restart: unless-stopped.')
    }
  }
  return findings
}

const EXAMPLE = `services:
  web:
    image: nginx:latest
    ports:
      - "8080:80"
    depends_on:
      db:
        condition: service_healthy
    networks:
      - frontend
  db:
    image: postgres:17
    restart: unless-stopped
    environment:
      POSTGRES_PASSWORD: hunter2
    ports:
      - "5432:5432"
    volumes:
      - data:/var/lib/postgresql/data

volumes:
  data:`

export const reviewDockerCompose = defineTool({
  name: 'review_docker_compose',
  title: 'Review a Compose file',
  description:
    'Check a Docker Compose file for undefined networks, volumes and services, clashing ports, exposed databases, plain-text secrets and unsafe settings. Nothing is started.',
  input: z.object({
    compose: z
      .string()
      .min(1)
      .max(20_000)
      .meta({ title: 'Compose file', description: 'The contents of compose.yaml.', examples: [EXAMPLE] })
  }),
  run: ({ compose }) => reviewReport(checkCompose(compose), 'No problems found by these checks.')
})
