import { z } from 'zod'
import { defineTool, type ReportItem } from './types'

const toIp = (value: number) => [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join('.')
const count = (value: number) => value.toLocaleString('en-US')

const AWS_RESERVED = 5

export const calculateSubnet = defineTool({
  name: 'calculate_subnet',
  title: 'Calculate a subnet',
  description:
    'Break an IPv4 CIDR block into its range, netmask and address counts, including how many addresses an AWS subnet leaves usable.',
  input: z.object({
    cidr: z
      .string()
      .max(18)
      .meta({ title: 'CIDR block', description: 'An IPv4 address and prefix length.', examples: ['10.0.16.0/20'] })
  }),
  run({ cidr }) {
    const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(cidr.trim())
    const parts = match?.slice(1).map(Number) ?? []
    const octets = parts.slice(0, 4)
    const prefix = parts[4]
    if (prefix === undefined || prefix > 32 || octets.some((octet) => octet > 255)) {
      throw new Error(`"${cidr}" is not a valid IPv4 CIDR block. Try something like 10.0.0.0/16.`)
    }

    const address = octets.reduce((total, octet) => total * 256 + octet, 0)
    const size = 2 ** (32 - prefix)
    const network = Math.floor(address / size) * size
    // /31 is point to point and /32 is a single host, so neither loses any addresses.
    const usable = prefix >= 31 ? size : size - 2

    const items: ReportItem[] = [
      { title: `${toIp(network)} to ${toIp(network + size - 1)}`, detail: 'Full range' },
      { title: toIp(2 ** 32 - size), detail: 'Netmask' },
      { title: `${count(usable)} usable host${usable === 1 ? '' : 's'}`, detail: 'On a standard network' },
      prefix >= 16 && prefix <= 28
        ? {
            title: `${count(size - AWS_RESERVED)} usable in AWS`,
            detail: 'AWS reserves five addresses in every subnet'
          }
        : { title: 'Not a valid AWS subnet size', detail: 'AWS subnets must be between /16 and /28', tone: 'info' }
    ]
    if (address !== network) {
      items.unshift({
        title: `${toIp(address)} is inside the block, not its start`,
        detail: `The network address is ${toIp(network)}`,
        tone: 'warning'
      })
    }
    return { summary: `${toIp(network)}/${prefix} holds ${count(size)} address${size === 1 ? '' : 'es'}.`, items }
  }
})
