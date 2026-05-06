export type PrinterDetectionMethod = 'direct_ip' | 'network_scan'

export interface DiscoveredPrinter {
  ipAddress: string
  hostname?: string
  openPorts: number[]
  detectionMethod: PrinterDetectionMethod
  isLikelyPrinter: boolean
}

export interface PrinterDiscoveryOptions {
  timeoutMs?: number
  concurrency?: number
  maxHosts?: number
  ports?: readonly number[]
}
