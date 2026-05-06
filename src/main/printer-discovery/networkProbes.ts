import { execFile } from 'node:child_process'
import { reverse } from 'node:dns/promises'
import { Socket } from 'node:net'

export const DEFAULT_PRINTER_PORTS = [9100, 631, 515, 161, 80, 443] as const

export async function validateIpResponds(ipAddress: string, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const isWindows = process.platform === 'win32'
    const args = isWindows
      ? ['-n', '1', '-w', String(timeoutMs), ipAddress]
      : ['-c', '1', '-W', String(Math.max(1, Math.ceil(timeoutMs / 1000))), ipAddress]

    let settled = false
    const done = (result: boolean): void => {
      if (settled) {
        return
      }

      settled = true
      resolve(result)
    }

    const child = execFile(
      'ping',
      args,
      {
        timeout: timeoutMs + 500,
        windowsHide: true
      },
      (error) => done(!error)
    )

    child.once('error', () => done(false))
  })
}

export async function scanPrinterPorts(
  ipAddress: string,
  ports: readonly number[],
  timeoutMs: number
): Promise<number[]> {
  const results = await Promise.all(
    ports.map(async (port) => ({
      port,
      isOpen: await isTcpPortOpen(ipAddress, port, timeoutMs)
    }))
  )

  return results.filter((result) => result.isOpen).map((result) => result.port)
}

export async function resolveHostname(ipAddress: string): Promise<string | undefined> {
  try {
    const [hostname] = await reverse(ipAddress)

    return hostname
  } catch {
    return undefined
  }
}

function isTcpPortOpen(ipAddress: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new Socket()
    let settled = false

    const done = (isOpen: boolean): void => {
      if (settled) {
        return
      }

      settled = true
      socket.removeAllListeners()
      socket.destroy()
      resolve(isOpen)
    }

    socket.setTimeout(timeoutMs)
    socket.once('connect', () => done(true))
    socket.once('timeout', () => done(false))
    socket.once('error', () => done(false))
    socket.connect(port, ipAddress)
  })
}
