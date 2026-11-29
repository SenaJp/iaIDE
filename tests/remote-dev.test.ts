import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createServer } from 'vite'
import { describe, expect, it } from 'vitest'
import { freezeIndexHtml } from '../electron.vite.config'

describe('phone client in dev', () => {
  it('RA-48 the dev server serves each page its own html, each still frozen after edits', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-remote-dev-'))
    fs.writeFileSync(path.join(root, 'index.html'), '<!doctype html><title>DESKTOP</title>')
    fs.writeFileSync(path.join(root, 'remote.html'), '<!doctype html><title>PHONE</title>')
    const server = await createServer({ root, configFile: false, logLevel: 'silent', plugins: [freezeIndexHtml()], server: { hmr: false, watch: null, port: 0 } })
    await server.listen()
    const base = server.resolvedUrls!.local[0]
    try {
      expect(await (await fetch(base)).text()).toContain('DESKTOP')
      expect(await (await fetch(base + 'remote.html')).text()).toContain('PHONE')
      fs.writeFileSync(path.join(root, 'remote.html'), '<!doctype html><title>PHONE2</title>')
      const again = await (await fetch(base + 'remote.html')).text()
      expect(again).toContain('PHONE')
      expect(again).not.toContain('PHONE2')
      expect(await (await fetch(base)).text()).toContain('DESKTOP')
    } finally {
      await server.close()
      fs.rmSync(root, { recursive: true, force: true })
    }
  })
})
