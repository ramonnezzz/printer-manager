import { assertValidIpv4Address, parseCidr } from './ipUtils'
import {
  DEFAULT_PRINTER_PORTS,
  resolveHostname,
  scanPrinterPorts,
  validateIpResponds
} from './networkProbes'
import type { DiscoveredPrinter, PrinterDetectionMethod, PrinterDiscoveryOptions } from './types'

const DEFAULT_TIMEOUT_MS = 800
const DEFAULT_CONCURRENCY = 32
const DEFAULT_MAX_HOSTS = 254
const PRINTER_SIGNAL_PORTS = new Set<number>([9100, 631, 515, 161])

interface NormalizedDiscoveryOptions {
  timeoutMs: number
  concurrency: number
  maxHosts: number
  ports: readonly number[]
}

export async function discoverPrinterByIp(
  ipAddress: string,
  options: PrinterDiscoveryOptions = {}
): Promise<DiscoveredPrinter> {
  assertValidIpv4Address(ipAddress)

  return probeHost(ipAddress, 'direct_ip', normalizeOptions(options))
}

export async function discoverPrintersInCidr(
  cidr: string,
  options: PrinterDiscoveryOptions = {}
): Promise<DiscoveredPrinter[]> {
  const normalizedOptions = normalizeOptions(options)
  const range = parseCidr(cidr, normalizedOptions.maxHosts)
  const results = await runWithConcurrency(
    range.hosts,
    normalizedOptions.concurrency,
    (ipAddress) => probeHost(ipAddress, 'network_scan', normalizedOptions)
  )

  return results.filter((result) => result.openPorts.length > 0 || result.isLikelyPrinter)
}

async function probeHost(
  ipAddress: string,
  detectionMethod: PrinterDetectionMethod,
  options: NormalizedDiscoveryOptions
): Promise<DiscoveredPrinter> {
  const [ipResponds, openPorts] = await Promise.all([
    validateIpResponds(ipAddress, options.timeoutMs),
    scanPrinterPorts(ipAddress, options.ports, options.timeoutMs)
  ])
  const hostname = ipResponds || openPorts.length > 0 ? await resolveHostname(ipAddress) : undefined

  return {
    ipAddress,
    ...(hostname ? { hostname } : {}),
    openPorts,
    detectionMethod,
    isLikelyPrinter: isLikelyPrinter(openPorts)
  }
}

function isLikelyPrinter(openPorts: readonly number[]): boolean {
  return openPorts.some((port) => PRINTER_SIGNAL_PORTS.has(port))
}

function normalizeOptions(options: PrinterDiscoveryOptions): NormalizedDiscoveryOptions {
  return {
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    concurrency: options.concurrency ?? DEFAULT_CONCURRENCY,
    maxHosts: options.maxHosts ?? DEFAULT_MAX_HOSTS,
    ports: options.ports ?? DEFAULT_PRINTER_PORTS
  }
}

async function runWithConcurrency<TInput, TOutput>(
  items: TInput[],
  concurrency: number,
  worker: (item: TInput) => Promise<TOutput>
): Promise<TOutput[]> {
  const results: TOutput[] = []
  let nextIndex = 0

  async function runNext(): Promise<void> {
    const currentIndex = nextIndex
    nextIndex += 1

    if (currentIndex >= items.length) {
      return
    }

    results[currentIndex] = await worker(items[currentIndex])
    await runNext()
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => runNext())

  await Promise.all(workers)

  return results
}
