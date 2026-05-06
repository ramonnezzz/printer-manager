const IPV4_OCTET_COUNT = 4
const IPV4_MAX_OCTET = 255
const IPV4_BITS = 32

export interface CidrRange {
  cidr: string
  networkAddress: string
  broadcastAddress: string
  prefixLength: number
  hosts: string[]
}

export function isValidIpv4Address(ipAddress: string): boolean {
  const octets = ipAddress.trim().split('.')

  if (octets.length !== IPV4_OCTET_COUNT) {
    return false
  }

  return octets.every((octet) => {
    if (!/^\d+$/.test(octet)) {
      return false
    }

    const value = Number(octet)

    return value >= 0 && value <= IPV4_MAX_OCTET
  })
}

export function assertValidIpv4Address(ipAddress: string): void {
  if (!isValidIpv4Address(ipAddress)) {
    throw new Error(`Invalid IPv4 address: ${ipAddress}`)
  }
}

export function parseCidr(cidr: string, maxHosts: number): CidrRange {
  const match = cidr.trim().match(/^([^/]+)\/(\d{1,2})$/)

  if (!match) {
    throw new Error(`Invalid CIDR notation: ${cidr}`)
  }

  const [, baseAddress, prefixValue] = match
  const prefixLength = Number(prefixValue)

  assertValidIpv4Address(baseAddress)

  if (!Number.isInteger(prefixLength) || prefixLength < 0 || prefixLength > IPV4_BITS) {
    throw new Error(`Invalid CIDR prefix length: ${prefixValue}`)
  }

  const baseAddressNumber = ipv4ToNumber(baseAddress)
  const mask = prefixLength === 0 ? 0 : (0xffffffff << (IPV4_BITS - prefixLength)) >>> 0
  const networkNumber = (baseAddressNumber & mask) >>> 0
  const broadcastNumber = (networkNumber | (~mask >>> 0)) >>> 0
  const firstHostNumber = prefixLength >= 31 ? networkNumber : networkNumber + 1
  const lastHostNumber = prefixLength >= 31 ? broadcastNumber : broadcastNumber - 1
  const hostCount = lastHostNumber >= firstHostNumber ? lastHostNumber - firstHostNumber + 1 : 0

  if (hostCount > maxHosts) {
    throw new Error(`CIDR range has ${hostCount} hosts. Limit is ${maxHosts}.`)
  }

  const hosts = Array.from({ length: hostCount }, (_, index) =>
    numberToIpv4(firstHostNumber + index)
  )

  return {
    cidr,
    networkAddress: numberToIpv4(networkNumber),
    broadcastAddress: numberToIpv4(broadcastNumber),
    prefixLength,
    hosts
  }
}

function ipv4ToNumber(ipAddress: string): number {
  return ipAddress
    .split('.')
    .map(Number)
    .reduce((total, octet) => ((total << 8) + octet) >>> 0, 0)
}

function numberToIpv4(value: number): string {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff].join(
    '.'
  )
}
