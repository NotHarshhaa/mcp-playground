import { z } from 'zod'
import { AWS_RESERVED, formatCount as count, isAwsSize, parseCidr, toIp } from './ipv4'
import { defineTool, type ReportItem } from './types'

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
    const { address, prefix, size, network } = parseCidr(cidr)
    // /31 is point to point and /32 is a single host, so neither loses any addresses.
    const usable = prefix >= 31 ? size : size - 2

    const items: ReportItem[] = [
      { title: `${toIp(network)} to ${toIp(network + size - 1)}`, detail: 'Full range' },
      { title: toIp(2 ** 32 - size), detail: 'Netmask' },
      { title: `${count(usable)} usable host${usable === 1 ? '' : 's'}`, detail: 'On a standard network' },
      isAwsSize(prefix)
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
