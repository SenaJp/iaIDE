import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UserBackgrounds, downloadImage, resolveBackgroundPath } from '../src/main/services/backgrounds'

const MB = 1024 * 1024
const png = (n: number): Uint8Array => new Uint8Array(n).fill(7)

function respond(body: Uint8Array | null, init: { status?: number; type?: string; length?: number } = {}): Promise<Response> {
  const headers: Record<string, string> = {}
  if (init.type !== undefined) headers['content-type'] = init.type
  if (init.length !== undefined) headers['content-length'] = String(init.length)
  return Promise.resolve(new Response(body, { status: init.status ?? 200, headers }))
}

describe('resolveBackgroundPath', () => {
  const dirs = { preset: '/app/resources/backgrounds', user: '/data/backgrounds' }

  it('maps preset and user hosts to their folders', () => {
    expect(resolveBackgroundPath('iaide-bg://preset/via-lactea.jpg', dirs)).toBe(path.join(dirs.preset, 'via-lactea.jpg'))
    expect(resolveBackgroundPath('iaide-bg://user/bg-1.webp', dirs)).toBe(path.join(dirs.user, 'bg-1.webp'))
  })

  it('refuses traversal, separators, bad extensions and unknown hosts', () => {
    for (const bad of [
      'iaide-bg://user/%2e%2e%2fsecret.jpg',
      'iaide-bg://user/..%2Fsecret.jpg',
      'iaide-bg://user/a%2Fb.jpg',
      'iaide-bg://user/a%5Cb.jpg',
      'iaide-bg://user/notes.txt',
      'iaide-bg://user/script.svg',
      'iaide-bg://user/png',
      'iaide-bg://user/jpg',
      'iaide-bg://other/x.jpg',
      'file:///etc/passwd',
      'iaide-bg://user/',
      'not a url'
    ]) {
      expect(resolveBackgroundPath(bad, dirs), bad).toBeNull()
    }
  })
})

describe('downloadImage', () => {
  afterEach(() => vi.useRealTimers())

  it('downloads an https image and keeps its type', async () => {
    const seen: string[] = []
    const r = await downloadImage('https://img.example/a', (u) => (seen.push(u), respond(png(10), { type: 'image/webp; charset=binary' })))
    expect(seen).toEqual(['https://img.example/a'])
    expect(r.ext).toBe('webp')
    expect(r.bytes).toEqual(Buffer.from(png(10)))
  })

  it('rejects non-https links without fetching', async () => {
    let called = false
    const f = (): Promise<Response> => ((called = true), respond(png(1), { type: 'image/png' }))
    await expect(downloadImage('http://img.example/a.png', f)).rejects.toThrow('Use um link https://')
    await expect(downloadImage('ftp://x/a.png', f)).rejects.toThrow('Use um link https://')
    expect(called).toBe(false)
  })

  it('rejects non-https redirects', async () => {
    const redirected = (): Promise<Response> =>
      respond(png(4), { type: 'image/png' }).then((r) => Object.defineProperties(r, { url: { value: 'http://evil.example/a.png' }, redirected: { value: true } }))
    await expect(downloadImage('https://x/a', redirected)).rejects.toThrow('Use um link https://')
    const safe = (): Promise<Response> => respond(png(4), { type: 'image/png' }).then((r) => Object.defineProperty(r, 'url', { value: 'https://cdn.example/a.png' }))
    expect((await downloadImage('https://x/a', safe)).ext).toBe('png')
  })

  it('http error status names the status', async () => {
    await expect(downloadImage('https://x/a', () => respond(null, { status: 404, type: 'text/html' }))).rejects.toThrow(
      'Não foi possível baixar a imagem (HTTP 404)'
    )
  })

  it('wrong content-type is refused', async () => {
    for (const type of ['text/html', 'image/svg+xml', '']) {
      await expect(downloadImage('https://x/a', () => respond(png(1), { type }))).rejects.toThrow(
        'O link não aponta para uma imagem png, jpg, webp ou gif'
      )
    }
  })

  it('over 15 MB is refused by header or by body', async () => {
    await expect(downloadImage('https://x/a', () => respond(png(1), { type: 'image/png', length: 15 * MB + 1 }))).rejects.toThrow(
      'A imagem passa de 15 MB'
    )
    await expect(downloadImage('https://x/a', () => respond(png(15 * MB + 1), { type: 'image/jpeg' }))).rejects.toThrow('A imagem passa de 15 MB')
    const exact = await downloadImage('https://x/a', () => respond(png(15 * MB), { type: 'image/jpeg' }))
    expect(exact.bytes.length).toBe(15 * MB)
  })

  it('timeout after 15 s', async () => {
    vi.useFakeTimers()
    const hang = (_u: string, init: { signal: AbortSignal }): Promise<Response> =>
      new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError'))))
    const p = downloadImage('https://x/a', hang)
    const settled = expect(p).rejects.toThrow('O download demorou mais de 15 s')
    await vi.advanceTimersByTimeAsync(14_999)
    let done = false
    void p.catch(() => (done = true))
    await Promise.resolve()
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await settled
  })

  it('timeout when the body stalls after the headers', async () => {
    vi.useFakeTimers()
    const stall = (_u: string, init: { signal: AbortSignal }): Promise<Response> => {
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(png(10))
          init.signal.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError')))
        }
      })
      return Promise.resolve(new Response(body, { headers: { 'content-type': 'image/png' } }))
    }
    const p = downloadImage('https://x/a', stall)
    const settled = expect(p).rejects.toThrow('O download demorou mais de 15 s')
    await vi.advanceTimersByTimeAsync(15_000)
    await settled
  })
})

describe('UserBackgrounds', () => {
  let dir: string
  let src: string
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-bg-'))
    src = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-src-'))
  })
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
    fs.rmSync(src, { recursive: true, force: true })
  })

  it('imports a picked file of an accepted type up to 15 MB', () => {
    const store = new UserBackgrounds(path.join(dir, 'backgrounds'))
    const file = path.join(src, 'Minha Foto.JPEG')
    fs.writeFileSync(file, png(15 * MB))
    const name = store.importFile(file)
    expect(name).toMatch(/\.jpeg$/)
    expect(store.exists(name)).toBe(true)
    expect(fs.readFileSync(path.join(store.dir, name)).length).toBe(15 * MB)

    const big = path.join(src, 'big.png')
    fs.writeFileSync(big, png(15 * MB + 1))
    expect(() => store.importFile(big)).toThrow('A imagem passa de 15 MB')
    const txt = path.join(src, 'notes.txt')
    fs.writeFileSync(txt, 'x')
    expect(() => store.importFile(txt)).toThrow('Escolha uma imagem png, jpg, webp ou gif')
    expect(fs.readdirSync(store.dir)).toEqual([name])
  })

  it('deletes previous user images when a new one is saved', () => {
    const store = new UserBackgrounds(dir)
    const a = store.save(Buffer.from('a'), 'png')
    const b = store.save(Buffer.from('b'), 'webp')
    expect(fs.readdirSync(dir)).toEqual([b])
    expect(store.exists(a)).toBe(false)
    expect(store.exists(b)).toBe(true)
  })
})
