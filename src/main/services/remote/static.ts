import fs from 'node:fs/promises'
import path from 'node:path'
import type { StaticFile } from './server'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
}

const traverses = (p: string): boolean => p.split('/').some((s) => s === '..' || s === '.') || p.includes('\\') || /%2e|%2f|%5c/i.test(p)

/**
 * The phone client's files, which the server hands out without a cookie (the page must load to pair).
 * Packaged: only `remote.html` and the built `assets/` from `out/renderer`. Dev: the Vite server, but only
 * the paths the phone client loads, never the desktop renderer's sources or files elsewhere on disk.
 */
export function staticSource(o: { dir: string } | { devUrl: string; repo: string; fetch?: typeof fetch }): (urlPath: string) => Promise<StaticFile | null> {
  if ('dir' in o) {
    return async (urlPath) => {
      const p = urlPath.split('?')[0]
      if (traverses(p) || !(p === '/remote.html' || /^\/assets\/[\w.-]+$/.test(p))) return null
      const file = path.join(o.dir, p)
      const body = await fs.readFile(file).catch(() => null)
      return body && { body, type: TYPES[path.extname(file)] ?? 'application/octet-stream' }
    }
  }
  const repo = o.repo.replace(/\/$/, '')
  const allowed = (p: string): boolean =>
    p === '/remote.html' ||
    p.startsWith('/remote/') ||
    p === '/@vite/client' ||
    p === '/@react-refresh' ||
    // Vite's virtual modules and bare packages only: `/@id/<absolute path>` would read any file Vite can reach.
    p.startsWith('/@id/__x00__') ||
    /^\/@id\/(@[\w.-]+\/)?[\w.-]+(\/[\w.-]+)*$/.test(p) ||
    p.startsWith('/node_modules/') ||
    p.startsWith(`/@fs${repo}/src/shared/`) ||
    p.startsWith(`/@fs${repo}/src/renderer/remote/`) ||
    (p.startsWith('/@fs/') && p.includes('/node_modules/'))
  const get = o.fetch ?? fetch
  return async (urlPath) => {
    const p = urlPath.split('?')[0]
    if (traverses(p) || !allowed(p)) return null
    const res = await get(o.devUrl.replace(/\/$/, '') + urlPath).catch(() => null)
    if (!res?.ok) return null
    const type = res.headers.get('content-type') ?? 'application/octet-stream'
    // Vite answers unknown paths with the desktop's index.html: the phone's only page is remote.html.
    if (type.startsWith('text/html') && p !== '/remote.html') return null
    return { body: Buffer.from(await res.arrayBuffer()), type }
  }
}
