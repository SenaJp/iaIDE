import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ENV_ERR, EnvFiles, MAX_ENV_BYTES } from '../src/main/services/envFiles'

let tmp: string
let main: string
let wt: string
let outside: string

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-env-')))
  main = path.join(tmp, 'main')
  wt = path.join(tmp, 'wt')
  outside = path.join(tmp, 'outside')
  for (const d of [main, wt, outside]) fs.mkdirSync(d)
})

afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

const service = (tracked: string[] | Error = []): EnvFiles =>
  new EnvFiles({
    isRoot: (p) => p === main || p === wt,
    mainRoot: (root) => (root === wt ? main : null),
    tracked: async (_root, names) => {
      if (tracked instanceof Error) throw tracked
      return new Set(names.filter((n) => tracked.includes(n)))
    }
  })

describe('EnvFiles', () => {
  it('lists only env file names at the root', async () => {
    fs.writeFileSync(path.join(main, '.env.local'), 'A=1')
    fs.writeFileSync(path.join(main, '.env'), 'B=2')
    fs.writeFileSync(path.join(main, '.envrc'), 'x')
    fs.writeFileSync(path.join(main, 'foo.env'), 'x')
    fs.mkdirSync(path.join(main, '.env.dir'))
    const list = await service(['.env.local']).list(main)
    expect(list.map((f) => [f.name, f.tracked])).toEqual([
      ['.env', false],
      ['.env.local', true]
    ])
  })

  it('refuses unknown roots', async () => {
    const s = service()
    expect(ENV_ERR.root).toBe('Pasta fora dos worktrees conhecidos')
    await expect(s.list(outside)).rejects.toThrow(ENV_ERR.root)
    expect(() => s.read(outside, '.env')).toThrow(ENV_ERR.root)
    expect(() => s.read(path.join(main, 'sub'), '.env')).toThrow(ENV_ERR.root)
    expect(() => s.write(outside, '.env', 'X=1', null)).toThrow(ENV_ERR.root)
    expect(() => s.copyable(outside)).toThrow(ENV_ERR.root)
    expect(fs.readdirSync(outside)).toEqual([])
  })

  it('refuses bad names', () => {
    const s = service()
    expect(ENV_ERR.name).toBe('Nome de arquivo inválido: use .env ou .env.<nome>')
    for (const bad of ['../outside/.env', '.env/../../x', 'foo.env', '.envrc']) {
      expect(() => s.write(main, bad, 'X=1', null), bad).toThrow(ENV_ERR.name)
      expect(() => s.read(main, bad), bad).toThrow(ENV_ERR.name)
    }
    expect(fs.readdirSync(outside)).toEqual([])
  })

  it('unreadable folder or failing git degrade', async () => {
    fs.writeFileSync(path.join(main, '.env'), 'A=1')
    expect((await service(new Error('git broke')).list(main)).map((f) => [f.name, f.tracked])).toEqual([['.env', false]])
    fs.rmSync(wt, { recursive: true })
    expect(await service().list(wt)).toEqual([])
  })

  it('creates with mode 600', () => {
    const s = service()
    const c = s.write(main, '.env', '', null)
    expect(fs.readFileSync(path.join(main, '.env'), 'utf8')).toBe('')
    expect(fs.statSync(path.join(main, '.env')).mode & 0o777).toBe(0o600)
    expect(c.mtimeMs).toBeGreaterThan(0)
  })

  it('create never overwrites', () => {
    fs.writeFileSync(path.join(main, '.env'), 'A=keep')
    expect(ENV_ERR.exists('.env')).toBe('.env já existe')
    expect(() => service().write(main, '.env', 'B=2', null)).toThrow(ENV_ERR.exists('.env'))
    expect(fs.readFileSync(path.join(main, '.env'), 'utf8')).toBe('A=keep')
  })

  it('save keeps mode and leaves no temp file', () => {
    const f = path.join(main, '.env')
    fs.writeFileSync(f, 'A=1')
    // 664 has group-write, which a 022 umask would strip from a plain writeFileSync({ mode }).
    fs.chmodSync(f, 0o664)
    const s = service()
    const r = s.read(main, '.env')
    s.write(main, '.env', 'A=2', r.mtimeMs)
    expect(fs.readFileSync(f, 'utf8')).toBe('A=2')
    expect(fs.statSync(f).mode & 0o777).toBe(0o664)
    expect(fs.readdirSync(main)).toEqual(['.env'])
  })

  it('refuses to save over outside edits', () => {
    const f = path.join(main, '.env')
    fs.writeFileSync(f, 'A=1')
    const s = service()
    const r = s.read(main, '.env')
    fs.writeFileSync(f, 'A=outside')
    fs.utimesSync(f, new Date(), new Date(r.mtimeMs + 5000))
    expect(ENV_ERR.changed('.env')).toBe('.env foi alterado fora do app. Recarregue antes de salvar.')
    expect(() => s.write(main, '.env', 'A=2', r.mtimeMs)).toThrow(ENV_ERR.changed('.env'))
    expect(fs.readFileSync(f, 'utf8')).toBe('A=outside')
  })

  it('writes through a symlink', () => {
    const target = path.join(outside, 'shared.env')
    fs.writeFileSync(target, 'A=1')
    fs.symlinkSync(target, path.join(wt, '.env'))
    const s = service()
    const r = s.read(wt, '.env')
    s.write(wt, '.env', 'A=2', r.mtimeMs)
    expect(fs.lstatSync(path.join(wt, '.env')).isSymbolicLink()).toBe(true)
    expect(fs.readFileSync(target, 'utf8')).toBe('A=2')
  })

  it('rejects files over 256 KB', () => {
    const s = service()
    expect(MAX_ENV_BYTES).toBe(256 * 1024)
    expect(ENV_ERR.big).toBe('O arquivo passa de 256 KB')
    expect(() => s.write(main, '.env.max', 'x'.repeat(MAX_ENV_BYTES), null)).not.toThrow()
    // The limit is in bytes: 'é' is 2 bytes in UTF-8.
    expect(() => s.write(main, '.env.utf', 'é'.repeat(MAX_ENV_BYTES / 2 + 1), null)).toThrow(ENV_ERR.big)
    expect(() => s.write(main, '.env', 'x'.repeat(MAX_ENV_BYTES + 1), null)).toThrow(ENV_ERR.big)
    fs.writeFileSync(path.join(main, '.env.big'), 'x'.repeat(MAX_ENV_BYTES + 1))
    expect(() => s.read(main, '.env.big')).toThrow(ENV_ERR.big)
  })

  describe('copy from main', () => {
    beforeEach(() => {
      fs.writeFileSync(path.join(main, '.env'), 'A=1\n# c\n')
      fs.writeFileSync(path.join(main, '.env.local'), 'B=2')
      fs.writeFileSync(path.join(main, '.env.test'), 'C=3')
      fs.writeFileSync(path.join(wt, '.env.local'), 'B=mine')
    })

    it('offers what main has and the worktree lacks', () => {
      expect(service().copyable(wt)).toEqual(['.env', '.env.test'])
    })

    it('copies the same content', () => {
      service().copyFromMain(wt, '.env')
      expect(fs.readFileSync(path.join(wt, '.env'), 'utf8')).toBe('A=1\n# c\n')
    })

    it('copy never overwrites', () => {
      expect(() => service().copyFromMain(wt, '.env.local')).toThrow(ENV_ERR.exists('.env.local'))
      expect(fs.readFileSync(path.join(wt, '.env.local'), 'utf8')).toBe('B=mine')
    })

    it('main worktree gets no copy offer', () => {
      expect(service().copyable(main)).toEqual([])
      expect(() => service().copyFromMain(main, '.env')).toThrow(ENV_ERR.noMain)
    })
  })
})
