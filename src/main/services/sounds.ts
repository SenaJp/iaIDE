import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { MAX_SOUND_BYTES, SOUND_EXTENSIONS, SOUND_SCHEME, isSoundName } from '@shared/sounds'

export const SOUND_ERR = {
  fileType: 'Escolha um som mp3, wav, ogg, m4a, aac ou aiff',
  big: 'O som passa de 5 MB'
}

/** Map an `iaide-sound://user/<name>` URL to a file, or null when it could escape its folder. */
export function resolveSoundPath(url: string, dir: string): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.protocol !== `${SOUND_SCHEME}:` || u.hostname !== 'user') return null
  let name: string
  try {
    name = decodeURIComponent(u.pathname.replace(/^\//, ''))
  } catch {
    return null
  }
  return isSoundName(name) ? path.join(dir, name) : null
}

/** File name part safe for `isSoundName`: lowercase, no accents, dashes for anything else. */
const slug = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[^a-z0-9]+|-+$/g, '') || 'som'

/** Sounds the user imported into userData/sounds; all of them are kept until removed. */
export class UserSounds {
  constructor(readonly dir: string) {}

  list(): string[] {
    if (!fs.existsSync(this.dir)) return []
    return fs.readdirSync(this.dir).filter(isSoundName).sort()
  }

  exists(name: string): boolean {
    return isSoundName(name) && fs.existsSync(path.join(this.dir, name))
  }

  /** Copy a picked file in. Returns the stored file name `<name>-<hash8>.<ext>`. */
  importFile(src: string): string {
    const ext = path.extname(src).slice(1).toLowerCase()
    if (!SOUND_EXTENSIONS.includes(ext)) throw new Error(SOUND_ERR.fileType)
    if (fs.statSync(src).size > MAX_SOUND_BYTES) throw new Error(SOUND_ERR.big)
    const bytes = fs.readFileSync(src)
    const name = `${slug(path.basename(src, path.extname(src)))}-${crypto.createHash('sha1').update(bytes).digest('hex').slice(0, 8)}.${ext}`
    fs.mkdirSync(this.dir, { recursive: true })
    fs.writeFileSync(path.join(this.dir, name), bytes)
    return name
  }

  remove(name: string): void {
    if (isSoundName(name)) fs.rmSync(path.join(this.dir, name), { force: true })
  }
}
