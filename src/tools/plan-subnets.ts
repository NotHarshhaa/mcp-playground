import { z } from 'zod'
import { AWS_RESERVED, formatCount, isAwsSize, parseCidr, toIp } from './ipv4'
import { defineTool } from './types'

export const planSubnets = defineTool({
  name: 'plan_subnets',
  title: 'Plan AWS subnets',
  description:
    'Split a VPC into equal subnets, one for each tier in each availability zone, and show what is left to grow into.',
  input: z.object({
    vpc_cidr: z
      .string()
      .max(18)
      .meta({ title: 'VPC CIDR block', description: 'From /16 to /28.', examples: ['10.0.0.0/16'] }),
    zones: z
      .number()
      .int()
      .min(1)
      .max(6)
      .default(3)
      .meta({ title: 'Availability zones', description: 'One to six.', examples: [3] }),
    tiers: z
      .string()
      .min(1)
      .max(120)
      .default('public, private, database')
      .meta({
        title: 'Tiers',
        description: 'Up to six names, separated by commas.',
        examples: ['public, private, database']
      })
  }),
  run({ vpc_cidr, zones, tiers }) {
    const vpc = parseCidr(vpc_cidr)
    if (!isAwsSize(vpc.prefix)) throw new Error('An AWS VPC must be between /16 and /28.')
    if (vpc.address !== vpc.network) {
      throw new Error(`The block must start at its network address: ${toIp(vpc.network)}/${vpc.prefix}.`)
    }
    const names = [
      ...new Set(
        tiers
          .split(',')
          .map((tier) => tier.trim())
          .filter(Boolean)
      )
    ]
    if (names.length === 0 || names.length > 6) throw new Error('Give between one and six tier names.')

    const needed = names.length * zones
    const prefix = vpc.prefix + Math.ceil(Math.log2(needed))
    if (!isAwsSize(prefix)) {
      throw new Error(`${needed} subnets do not fit in a /${vpc.prefix}. AWS subnets cannot be smaller than /28.`)
    }
    const size = 2 ** (32 - prefix)
    const spare = vpc.size / size - needed

    return {
      summary: `${needed} subnets of /${prefix}, with ${formatCount(size - AWS_RESERVED)} usable addresses each.`,
      items: [
        ...names.flatMap((name, tier) =>
          Array.from({ length: zones }, (_, zone) => ({
            title: `${toIp(vpc.network + (tier * zones + zone) * size)}/${prefix}`,
            detail: `${name}, zone ${'abcdef'[zone]}`
          }))
        ),
        spare
          ? {
              title: `${spare} more subnet${spare === 1 ? '' : 's'} of this size left`,
              detail: `Free from ${toIp(vpc.network + needed * size)}`,
              tone: 'ok' as const
            }
          : {
              title: 'No room left',
              detail: 'Start with a larger VPC if you expect to grow.',
              tone: 'warning' as const
            }
      ]
    }
  }
})
