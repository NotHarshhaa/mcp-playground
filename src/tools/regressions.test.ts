import { describe, expect, it } from 'vitest'
import { TOOLS } from '.'
import { checkManifest } from './check-kubernetes-yaml'
import { checkCompose } from './review-docker-compose'
import { reviewDockerfileSource } from './review-dockerfile'
import { checkWorkflow } from './review-github-workflow'
import { checkToolDefinitions } from './review-mcp-tool'

const run = (name: string, args: unknown) => TOOLS.find((tool) => tool.name === name)!.run(args)
const titles = (items: { title: string }[]) => items.map((item) => item.title).join('\n')
const dockerfile = (source: string) => titles(reviewDockerfileSource(source))

describe('review_dockerfile', () => {
  it('follows USER through a stage built on another stage', () => {
    expect(dockerfile('FROM node:24 AS base\nUSER node\nFROM Base AS final\nCMD ["x"]')).toBe('')
    expect(dockerfile('FROM node:24 AS build\nUSER node\nFROM node:24')).toContain('runs as root')
  })

  it('only treats install as an apt install in the same command', () => {
    const found = dockerfile('FROM node:24\nRUN apt-get update && npm install\nUSER a')
    expect(found).not.toContain('waits for an answer')
    expect(found).toContain('apt update on its own')
  })

  it('accepts combined apt flags', () => {
    for (const flags of ['-yqq', '-qqy', '-qq', '--yes']) {
      expect(dockerfile(`FROM debian:12\nRUN apt-get install ${flags} curl\nUSER a`)).not.toContain('waits')
    }
  })

  it('tells secrets from settings that only sound like them', () => {
    const env = (value: string) => dockerfile(`FROM node:24\nENV ${value}\nUSER a`)
    for (const safe of ['MAX_TOKENS=4096', 'API_TOKEN="$X"', 'API_TOKEN=""', 'DB_PASSWORD_FILE=/run/secrets/db']) {
      expect(env(safe), safe).toBe('')
    }
    for (const bad of ['API_TOKEN=abc', 'PORT=1 DB_PASSWORD="a b"', 'API_KEY abc', 'AWS_SECRET_ACCESS_KEY=x']) {
      expect(env(bad), bad).toContain('secret stored')
    }
  })

  it('does not mistake a shift or here-string for a heredoc', () => {
    for (const line of ['echo $((1 << 3))', 'cat <<< word']) {
      expect(dockerfile(`FROM node:24\nRUN ${line}\nRUN sudo x\nUSER a`)).toContain('sudo')
    }
  })
})

describe('check_kubernetes_yaml', () => {
  it('ignores token limits and expands merge keys', () => {
    const found = titles(
      checkManifest(`apiVersion: v1
kind: Pod
metadata: { name: a }
spec:
  containers:
    - &base
      name: a
      image: a:1
      env: [{ name: MAX_TOKENS, value: "4096" }]
    - <<: *base
      name: b`)
    )
    expect(found).not.toContain('secret')
    expect(found).not.toContain('b has no image')
  })
})

describe('review_github_workflow', () => {
  it('reports an empty trigger and a job with write-all', () => {
    const found = titles(
      checkWorkflow('on:\njobs: { a: { runs-on: x, permissions: write-all, steps: [{ run: x }] } }')
    )
    expect(found).toContain('No trigger')
    expect(found).toContain('a: token can write to everything')
  })
})

describe('review_mcp_tool', () => {
  it('reads camelCase names', () => {
    const tool = { name: 'deleteUser', inputSchema: { type: 'object' }, annotations: { readOnlyHint: true } }
    expect(titles(checkToolDefinitions(JSON.stringify(tool)))).toContain('marked read-only')
  })
})

describe('estimate_token_cost', () => {
  it('does not round a tiny cost down to nothing', () => {
    const args = { input_tokens: 100, output_tokens: 0, requests_per_day: 1, input_price: 0.02, output_price: 0 }
    expect(titles(run('estimate_token_cost', args).items)).toContain('$0.000002 per request')
  })
})

describe('review_docker_compose', () => {
  const compose = (source: string) => titles(checkCompose(source))

  it('passes a sound file', () => {
    expect(
      compose(`
x-base: &base { restart: always }
services:
  web: { <<: *base, build: ., ports: ["8080:80"], depends_on: [db], volumes: ["./src:/src", "C:/x:/x"] }
  db:
    <<: *base
    image: postgres:17
    ports: ["127.0.0.1:5432:5432"]
    volumes: ["data:/data", "/anonymous"]
    environment: ["POSTGRES_PASSWORD=$PW", "POSTGRES_PASSWORD_FILE=/run/secrets/pw"]
volumes: { data: }`)
    ).toBe('')
  })

  it('finds missing references, clashes and unsafe settings', () => {
    const found = compose(`
version: "3"
services:
  a: { image: x, ports: ["80:80"], networks: [n], volumes: ["vol:/v", "/var/run/docker.sock:/s"], depends_on: [zzz] }
  b: { image: "redis:8", ports: ["0.0.0.0:80:80", { target: 6379, published: 6379 }], environment: { API_KEY: abc } }
  c: { privileged: true, depends_on: { b: { condition: service_healthy } } }`)
    for (const expected of [
      'version is obsolete',
      'a: unpinned image',
      'a: network n is not defined',
      'a: volume vol is not defined',
      'a: mounts the Docker socket',
      'a: depends on a service that does not exist',
      'b: port 80 is already taken',
      'b: Redis is open to the network',
      'b: secret in plain text',
      'c: no image or build',
      'c: privileged',
      'c: waits for b to be healthy'
    ]) {
      expect(found).toContain(expected)
    }
    expect(() => checkCompose('kind: Pod')).toThrow('Compose file')
  })
})

describe('estimate_gpu_memory', () => {
  it('adds up weights and cache', () => {
    const report = run('estimate_gpu_memory', {
      parameters_billion: 8,
      layers: 32,
      kv_heads: 8,
      head_size: 128,
      context_tokens: 8192,
      concurrent_requests: 4
    })
    // 8e9 × 2 bytes is 14.9 GiB, and 128 KiB a token × 8192 tokens × 4 requests is 4 GiB.
    expect(titles(report.items)).toContain('14.9 GiB for the weights\n4 GiB for the key-value cache')
    expect(report.summary).toBe('About 20.8 GiB of GPU memory.')
    expect(titles(report.items)).toContain('2 × 16 GB cards\n1 × 24 GB card')
  })
})
