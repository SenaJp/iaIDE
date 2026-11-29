import http from 'node:http'
import https from 'node:https'
import type { AddressInfo, Socket } from 'node:net'
import type { Leaf } from './certs'

export interface RemoteServerDeps {
  /** The CA the setup page and the profile hand out. */
  ca: () => { certPem: string; fingerprint: string }
  /** iOS profile installing the CA (`mobileconfig`). */
  profile: () => string
  log: (line: string) => void
}

export interface ListenOptions {
  httpsPort: number
  httpPort: number
  host?: string
  leaf: Leaf
}

export class PortInUseError extends Error {
  constructor(readonly port: number) {
    super(`port ${port} in use`)
  }
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** Plain-HTTP page that installs the CA; it carries no secret, so it is safe without TLS. */
export function setupPage(fingerprint: string): string {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>iaIDE · Instalar certificado</title>
<style>
body{font:16px/1.5 -apple-system,system-ui,sans-serif;margin:0;padding:24px max(16px,env(safe-area-inset-right)) 32px max(16px,env(safe-area-inset-left));background:#141a21;color:#d7dee6}
h1{font-size:20px;margin:0 0 16px}ol{padding-left:20px}li{margin:8px 0}code{font:13px ui-monospace,monospace;word-break:break-all;color:#f2b84b}
a.btn{display:block;text-align:center;margin:20px 0;padding:14px;border-radius:10px;background:#8ea2ff;color:#141a21;font-weight:600;text-decoration:none}
</style></head><body>
<h1>Instalar certificado do iaIDE</h1>
<p>Confira se esta impressão digital é igual à mostrada no Mac, em Aparelhos:</p>
<p><code>${esc(fingerprint)}</code></p>
<a class="btn" href="/ca.mobileconfig">Baixar certificado</a>
<ol>
<li>Ajustes › Geral › VPN e Gerenciamento de Dispositivos › instalar iaIDE Remote CA</li>
<li>Ajustes › Geral › Sobre › Ajustes de Confiança de Certificados › ativar iaIDE Remote CA</li>
<li>Volte ao Mac e escaneie o QR "2. Parear".</li>
</ol>
</body></html>
`
}

/** The two listeners of remote access: HTTPS for paired devices and HTTP that only installs the CA. */
export class RemoteServer {
  private https: https.Server | null = null
  private http: http.Server | null = null
  private sockets = new Set<Socket>()

  constructor(private d: RemoteServerDeps) {}

  /** Resolves with the bound ports; rejects with `PortInUseError` and leaves nothing open. */
  async listen(o: ListenOptions): Promise<{ httpsPort: number; httpPort: number }> {
    const host = o.host ?? '0.0.0.0'
    const secure = https.createServer({ key: o.leaf.keyPem, cert: o.leaf.certPem }, (req, res) => this.handleHttps(req, res))
    const plain = http.createServer((req, res) => this.handleSetup(req, res))
    for (const s of [secure, plain]) s.on('connection', (sock) => this.track(sock))
    try {
      await bind(secure, o.httpsPort, host)
      await bind(plain, o.httpPort, host)
    } catch (e) {
      await Promise.all([secure, plain].map(stop))
      throw e
    }
    this.https = secure
    this.http = plain
    return { httpsPort: (secure.address() as AddressInfo).port, httpPort: (plain.address() as AddressInfo).port }
  }

  async close(): Promise<void> {
    for (const s of this.sockets) s.destroy()
    this.sockets.clear()
    await Promise.all([this.https, this.http].filter((s): s is http.Server => !!s).map(stop))
    this.https = null
    this.http = null
  }

  private track(sock: Socket): void {
    this.sockets.add(sock)
    sock.on('close', () => this.sockets.delete(sock))
  }

  private handleSetup(req: http.IncomingMessage, res: http.ServerResponse): void {
    const path = new URL(req.url ?? '/', 'http://x').pathname
    if (req.method === 'GET' && path === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(setupPage(this.d.ca().fingerprint))
      return
    }
    if (req.method === 'GET' && path === '/ca.mobileconfig') {
      res
        .writeHead(200, { 'Content-Type': 'application/x-apple-aspen-config', 'Content-Disposition': 'attachment; filename="iaide-remote-ca.mobileconfig"' })
        .end(this.d.profile())
      return
    }
    res.writeHead(404).end()
  }

  protected handleHttps(_req: http.IncomingMessage, res: http.ServerResponse): void {
    res.writeHead(404).end()
  }
}

function bind(s: http.Server, port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (e: NodeJS.ErrnoException): void => reject(e.code === 'EADDRINUSE' ? new PortInUseError(port) : e)
    s.once('error', onError)
    s.listen(port, host, () => {
      s.off('error', onError)
      resolve()
    })
  })
}

function stop(s: http.Server): Promise<void> {
  return new Promise((resolve) => (s.listening ? s.close(() => resolve()) : resolve()))
}
