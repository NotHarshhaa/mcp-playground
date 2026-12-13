export const AWS_RESERVED = 5

/** AWS accepts VPC and subnet sizes from /16 to /28. */
export const isAwsSize = (prefix: number) => prefix >= 16 && prefix <= 28

export const toIp = (value: number) => [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join('.')

export const formatCount = (value: number) => value.toLocaleString('en-US')

export function parseCidr(cidr: string) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(cidr.trim())
  const parts = match?.slice(1).map(Number) ?? []
  const octets = parts.slice(0, 4)
  const prefix = parts[4]
  if (prefix === undefined || prefix > 32 || octets.some((octet) => octet > 255)) {
    throw new Error(`"${cidr}" is not a valid IPv4 CIDR block. Try something like 10.0.0.0/16.`)
  }
  const address = octets.reduce((total, octet) => total * 256 + octet, 0)
  const size = 2 ** (32 - prefix)
  return { address, prefix, size, network: Math.floor(address / size) * size }
}
