import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { BACKGROUND_SCHEME, IMAGE_EXTENSIONS, MAX_IMAGE_BYTES, isImageName } from '@shared/backgrounds'

const TYPE_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }

export const ERR = {
  https: 'Use um link https://',
  status: (s: number) => `Não foi possível baixar a imagem (HTTP ${s})`,
  type: 'O link não aponta para uma imagem png, jpg, webp ou gif',
  big: 'A imagem passa de 15 MB',
  timeout: 'O download demorou mais de 15 s',
  network: (m: string) => `Não foi possível baixar a imagem: ${m}`,
  fileType: 'Escolha uma imagem png, jpg, webp ou gif'
}

/** Map an `iaide-bg://preset|user/<name>` URL to a file, or null when it could escape its folder. */
export function resolveBackgroundPath(url: string, dirs: { preset: string; user: string }): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.protocol !== `${BACKGROUND_SCHEME}:`) return null
  const dir = u.hostname === 'preset' ? dirs.preset : u.hostname === 'user' ? dirs.user : null
  if (!dir) return null
  let name: string
  try {
    name = decodeURIComponent(u.pathname.replace(/^\//, ''))
  } catch {
    return null
  }
  return isImageName(name) ? path.join(dir, name) : null
}

/** Download an https image within the time and size limits; errors carry the message shown to the user. */
export async function downloadImage(
  url: string,
  fetchFn: (url: string, init: { signal: AbortSignal }) => Promise<Response>,
  opts: { timeoutMs?: number; maxBytes?: number } = {}
): Promise<{ bytes: Buffer; ext: string }> {
  const { timeoutMs = 15_000, maxBytes = MAX_IMAGE_BYTES } = opts
  if (!/^https:\/\/\S+$/i.test(url.trim())) throw new Error(ERR.https)
  const ctrl = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    ctrl.abort()
  }, timeoutMs)
  try {
    let res: Response
    try {
      res = await fetchFn(url.trim(), { signal: ctrl.signal })
    } catch (e) {
      throw new Error(timedOut ? ERR.timeout : ERR.network(e instanceof Error ? e.message : String(e)))
    }
    // A redirect may leave https; only the typed link was checked so far.
    if (res.url && !/^https:\/\//i.test(res.url)) throw new Error(ERR.https)
    if (!res.ok) throw new Error(ERR.status(res.status))
    const ext = TYPE_EXT[(res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()]
    if (!ext) throw new Error(ERR.type)
    if (Number(res.headers.get('content-length')) > maxBytes) throw new Error(ERR.big)
    const chunks: Uint8Array[] = []
    let total = 0
    const reader = res.body?.getReader()
    try {
      for (;;) {
        const { done, value } = reader ? await reader.read() : { done: true, value: undefined }
        if (done) break
        total += value.byteLength
        if (total > maxBytes) {
          ctrl.abort()
          throw new Error(ERR.big)
        }
        chunks.push(value)
      }
    } catch (e) {
      if (timedOut) throw new Error(ERR.timeout)
      throw e
    }
    return { bytes: Buffer.concat(chunks), ext }
  } finally {
    clearTimeout(timer)
  }
}

/** The user's own background image; only the latest one is kept on disk. */
export class UserBackgrounds {
  constructor(readonly dir: string) {}

  exists(name: string): boolean {
    return isImageName(name) && fs.existsSync(path.join(this.dir, name))
  }

  /** Copy a picked file in. Returns the stored file name. */
  importFile(src: string): string {
    const ext = path.extname(src).slice(1).toLowerCase()
    if (!IMAGE_EXTENSIONS.includes(ext)) throw new Error(ERR.fileType)
    if (fs.statSync(src).size > MAX_IMAGE_BYTES) throw new Error(ERR.big)
    return this.save(fs.readFileSync(src), ext)
  }

  save(bytes: Buffer, ext: string): string {
    fs.mkdirSync(this.dir, { recursive: true })
    const name = `bg-${Date.now().toString(36)}-${crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 8)}.${ext}`
    fs.writeFileSync(path.join(this.dir, name), bytes)
    for (const f of fs.readdirSync(this.dir)) if (f !== name) fs.rmSync(path.join(this.dir, f), { force: true })
    return name
  }
}
