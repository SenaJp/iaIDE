import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readProjectReadme } from '../src/main/services/readme'

let dir: string
let root: string

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-readme-'))
  root = path.join(dir, 'repo')
  fs.mkdirSync(root)
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

const write = (name: string, text: string, at = root): void => fs.writeFileSync(path.join(at, name), text)

describe('project readme reader', () => {
  it('picks the readme by name order, any case', () => {
    write('README', 'plain')
    expect(readProjectReadme(root)).toEqual({ file: 'README', markdown: 'plain' })
    write('Readme.markdown', 'markdown ext')
    expect(readProjectReadme(root)).toEqual({ file: 'Readme.markdown', markdown: 'markdown ext' })
    write('readme.MD', 'md wins')
    expect(readProjectReadme(root)).toEqual({ file: 'readme.MD', markdown: 'md wins' })
    // Names that only start like a README are not one.
    const other = path.join(dir, 'other')
    fs.mkdirSync(other)
    write('README-dev.md', 'no', other)
    write('readme.txt', 'no', other)
    expect(readProjectReadme(other)).toBe(null)
  })

  it('missing or unreadable readme gives null', () => {
    expect(readProjectReadme(root)).toBe(null)
    expect(readProjectReadme(path.join(dir, 'nope'))).toBe(null)
    // A folder named README.md is not a file to read.
    fs.mkdirSync(path.join(root, 'README.md'))
    expect(readProjectReadme(root)).toBe(null)
  })

  it('caps the read at 256 KB', () => {
    write('README.md', 'a'.repeat(256 * 1024) + 'TAIL')
    const r = readProjectReadme(root)!
    expect(r.markdown.length).toBe(256 * 1024)
    expect(r.markdown.includes('TAIL')).toBe(false)
  })

  it('refuses a symlink out of the root', () => {
    write('secret.md', 'outside', dir)
    fs.symlinkSync(path.join(dir, 'secret.md'), path.join(root, 'README.md'))
    expect(readProjectReadme(root)).toBe(null)
    // A sibling folder whose name starts with the root's ("repo-evil" next to "repo") is outside too.
    fs.rmSync(path.join(root, 'README.md'))
    fs.mkdirSync(path.join(dir, 'repo-evil'))
    write('README.md', 'sibling', path.join(dir, 'repo-evil'))
    fs.symlinkSync(path.join(dir, 'repo-evil', 'README.md'), path.join(root, 'README.md'))
    expect(readProjectReadme(root)).toBe(null)
    // A link to a file inside the project is fine.
    fs.rmSync(path.join(root, 'README.md'))
    fs.mkdirSync(path.join(root, 'docs'))
    write('intro.md', 'inside', path.join(root, 'docs'))
    fs.symlinkSync(path.join(root, 'docs', 'intro.md'), path.join(root, 'README.md'))
    expect(readProjectReadme(root)).toEqual({ file: 'README.md', markdown: 'inside' })
  })
})
