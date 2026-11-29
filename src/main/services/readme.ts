import fs from 'node:fs'
import path from 'node:path'
import { README_MAX, README_NAMES } from '@shared/readme'

/** The project's README at `root`: first of `README_NAMES` (any case), at most `README_MAX` bytes; a link out of the root is not read. */
export function readProjectReadme(root: string): { file: string; markdown: string } | null {
  let names: string[]
  try {
    names = fs.readdirSync(root)
  } catch {
    return null
  }
  for (const wanted of README_NAMES) {
    const name = names.find((n) => n.toLowerCase() === wanted)
    if (!name) continue
    const markdown = readInside(root, name)
    return markdown === null ? null : { file: name, markdown }
  }
  return null
}

function readInside(root: string, name: string): string | null {
  let fd: number | null = null
  try {
    const real = fs.realpathSync(path.join(root, name))
    const realRoot = fs.realpathSync(root)
    if (!real.startsWith(realRoot + path.sep)) return null
    if (!fs.statSync(real).isFile()) return null
    fd = fs.openSync(real, 'r')
    const buf = Buffer.alloc(README_MAX)
    const n = fs.readSync(fd, buf, 0, README_MAX, 0)
    return buf.subarray(0, n).toString('utf8')
  } catch {
    return null
  } finally {
    if (fd !== null) fs.closeSync(fd)
  }
}
