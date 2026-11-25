import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import config from '../electron.vite.config'

const renderer = (config as { renderer: { server?: { hmr?: unknown; watch?: unknown } } }).renderer

describe('dev without hot reload', () => {
  it('dev script does not watch main', () => {
    const dev: string = JSON.parse(fs.readFileSync('package.json', 'utf8')).scripts.dev
    expect(dev).toBe('electron-vite dev')
  })

  it('renderer has no hmr', () => {
    expect(renderer.server?.hmr).toBe(false)
  })

  it('renderer does not watch files', () => {
    expect(renderer.server?.watch).toBeNull()
  })
})
