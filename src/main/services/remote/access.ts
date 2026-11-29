import type { NetworkInterfaceInfo } from 'node:os'
import { HTTPS_PORT, HTTP_PORT, portBusy } from '@shared/remote'
import { type RemoteCerts, lanAddresses } from './certs'
import { PortInUseError, type RemoteServer } from './server'

export const ADDRESS_CHECK_MS = 30_000

export interface AccessStatus {
  enabled: boolean
  error: string | null
  addresses: string[]
}

/** "Acesso remoto" on/off: certificates for the current addresses, both listeners, and a 30 s address watch. */
export class RemoteAccess {
  private running = false
  private error: string | null = null
  private addresses: string[] = []
  private stopWatch: (() => void) | null = null
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    private o: {
      server: Pick<RemoteServer, 'listen' | 'close' | 'setLeaf'>
      certs: Pick<RemoteCerts, 'leaf'>
      interfaces: () => NodeJS.Dict<NetworkInterfaceInfo[]>
      ports?: { https: number; http: number }
      host?: string
      every?: (ms: number, fn: () => void) => () => void
      log?: (line: string) => void
      changed?: () => void
    }
  ) {}

  /** Serialized: a fast on/off/on from the toggle never runs two listens at once. */
  apply(enabled: boolean): Promise<AccessStatus> {
    const run = this.queue.then(() => (enabled ? this.start() : this.stop()))
    this.queue = run.catch(() => undefined)
    return run
  }

  status(): AccessStatus {
    return { enabled: this.running, error: this.error, addresses: this.addresses }
  }

  private async start(): Promise<AccessStatus> {
    if (this.running) return this.status()
    const addresses = lanAddresses(this.o.interfaces())
    const ports = this.o.ports ?? { https: HTTPS_PORT, http: HTTP_PORT }
    try {
      await this.o.server.listen({ httpsPort: ports.https, httpPort: ports.http, host: this.o.host, leaf: this.o.certs.leaf(addresses) })
    } catch (e) {
      if (!(e instanceof PortInUseError)) throw e
      this.error = portBusy(e.port)
      this.o.log?.(`[remote] ${this.error}`)
      this.o.changed?.()
      return this.status()
    }
    this.running = true
    this.error = null
    this.addresses = addresses
    const every = this.o.every ?? ((ms, fn) => {
      const t = setInterval(fn, ms)
      return () => clearInterval(t)
    })
    this.stopWatch = every(ADDRESS_CHECK_MS, () => this.checkAddresses())
    this.o.changed?.()
    return this.status()
  }

  private async stop(): Promise<AccessStatus> {
    this.stopWatch?.()
    this.stopWatch = null
    if (this.running) await this.o.server.close()
    this.running = false
    this.error = null
    this.addresses = []
    this.o.changed?.()
    return this.status()
  }

  private checkAddresses(): void {
    if (!this.running) return
    const now = lanAddresses(this.o.interfaces())
    if ([...now].sort().join() === [...this.addresses].sort().join()) return
    this.addresses = now
    this.o.server.setLeaf(this.o.certs.leaf(now))
    this.o.changed?.()
  }
}
