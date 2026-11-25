import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createServer } from 'vite'
import { describe, expect, it } from 'vitest'
import config, { freezeIndexHtml } from '../electron.vite.config'

const renderer = (config as { renderer: { server?: { hmr?: unknown; watch?: unknown } } }).renderer

describe('dev without hot reload', () => {
  it('dev script does not watch main', () => {
    const dev: string = JSON.parse(fs.readFileSync('package.json', 'utf8')).scripts.dev
    expect(dev).toBe('electron-vite dev')
  })

  it('renderer has no hmr', () => {
    expect(renderer.server?.hmr).toBe(false)
  })

  it('renderer does not watch files', async () => {
    expect(renderer.server?.watch).toBeNull()
    // A real server with the renderer's settings: edits after the first load never reach a reload.
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-nohmr-'))
    fs.writeFileSync(path.join(root, 'index.html'), '<!doctype html><title>OLD</title><script type="module" src="/main.js"></script>')
    fs.writeFileSync(path.join(root, 'main.js'), 'export const v = "OLD"\n')
    const server = await createServer({ root, configFile: false, logLevel: 'silent', plugins: [freezeIndexHtml()], server: { ...(renderer.server as object), port: 0 } })
    await server.listen()
    const base = server.resolvedUrls!.local[0]
    try {
      const html1 = await (await fetch(base)).text()
      const js1 = await (await fetch(base + 'main.js')).text()
      fs.writeFileSync(path.join(root, 'index.html'), '<!doctype html><title>NEW</title><script type="module" src="/main.js"></script>')
      fs.writeFileSync(path.join(root, 'main.js'), 'export const v = "NEW"\n')
      await new Promise((r) => setTimeout(r, 300))
      const html2 = await (await fetch(base)).text()
      const js2 = await (await fetch(base + 'main.js')).text()
      expect(html1).toContain('OLD')
      expect(js1).toContain('OLD')
      expect(html2).toContain('OLD')
      expect(js2).toContain('OLD')
    } finally {
      await server.close()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})
