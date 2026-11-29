import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { staticSource } from '../src/main/services/remote/static'

let tmp: string

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-remote-static-')))
  fs.mkdirSync(path.join(tmp, 'assets'))
  fs.writeFileSync(path.join(tmp, 'remote.html'), '<html>phone</html>')
  fs.writeFileSync(path.join(tmp, 'index.html'), '<html>desktop</html>')
  fs.writeFileSync(path.join(tmp, 'assets', 'remote-abc.js'), 'js')
  fs.writeFileSync(path.join(tmp, 'assets', 'remote-abc.css'), 'css')
  fs.mkdirSync(path.join(tmp, 'assets', 'sub'))
  fs.writeFileSync(path.join(tmp, 'assets', 'sub', 'x.js'), 'x')
})

afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('static files', () => {
  it('RA-19 static: packaged, only remote.html and built assets are served', async () => {
    const get = staticSource({ dir: tmp })
    expect(await get('/remote.html')).toEqual({ body: Buffer.from('<html>phone</html>'), type: 'text/html; charset=utf-8' })
    expect(await get('/remote.html?v=1')).toMatchObject({ type: 'text/html; charset=utf-8' })
    expect(await get('/assets/remote-abc.js')).toEqual({ body: Buffer.from('js'), type: 'text/javascript; charset=utf-8' })
    expect((await get('/assets/remote-abc.css'))?.type).toBe('text/css; charset=utf-8')
    for (const p of ['/index.html', '/assets/../index.html', '/assets/%2e%2e/index.html', '/assets/sub/x.js', '/assets/missing.js', '/../remote.html', '/etc/passwd', '/assets/'])
      expect(await get(p), p).toBeNull()
  })

  it('RA-19 static: dev, only the phone client paths reach the Vite server', async () => {
    const asked: string[] = []
    const fake = (async (url: string) => {
      asked.push(url)
      return url.endsWith('/missing.ts') ? new Response('', { status: 404 }) : new Response('ok', { headers: { 'content-type': 'text/javascript' } })
    }) as typeof fetch
    const get = staticSource({ devUrl: 'http://localhost:5173/', repo: '/Users/me/iaIDE', fetch: fake })
    for (const p of [
      '/remote.html',
      '/remote/main.tsx?t=1',
      '/@vite/client',
      '/@react-refresh',
      '/@id/__x00__react',
      '/node_modules/.vite/deps/react.js?v=1',
      '/@fs/Users/me/iaIDE/src/shared/remote.ts',
      '/@fs/Users/me/iaIDE/node_modules/@fontsource/ibm-plex-sans/files/a.woff2'
    ])
      expect(await get(p), p).toEqual({ body: Buffer.from('ok'), type: 'text/javascript' })
    expect(asked[1]).toBe('http://localhost:5173/remote/main.tsx?t=1')
    asked.length = 0
    for (const p of [
      '/index.html',
      '/src/main.tsx',
      '/src/App.tsx',
      '/@fs/Users/me/iaIDE/src/main/index.ts',
      '/@fs/Users/me/.ssh/id_rsa',
      '/@fs/etc/passwd',
      '/remote/../src/App.tsx',
      '/node_modules/../src/App.tsx',
      '/@fs/Users/me/iaIDE/node_modules/%2e%2e/.env',
      '/@id//Users/me/iaIDE/src/main/services/remote/devices.ts',
      '/@id//etc/hosts',
      '/@id/Users/me/iaIDE/electron.vite.config.ts/../x'
    ])
      expect(await get(p), p).toBeNull()
    expect(asked).toEqual([])
    expect(await get('/remote/missing.ts')).toBeNull()
    expect(await get('/@id/@xterm/headless')).toEqual({ body: Buffer.from('ok'), type: 'text/javascript' })
    // The Vite fallback page (desktop index.html) never reaches the phone under another path.
    const html = (async () => new Response('<html>desktop</html>', { headers: { 'content-type': 'text/html' } })) as typeof fetch
    const viaFallback = staticSource({ devUrl: 'http://localhost:5173', repo: '/Users/me/iaIDE', fetch: html })
    expect(await viaFallback('/remote/unknown')).toBeNull()
    expect(await viaFallback('/@id/react')).toBeNull()
    expect(await viaFallback('/remote.html')).toEqual({ body: Buffer.from('<html>desktop</html>'), type: 'text/html' })
  })
})
