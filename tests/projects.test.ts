import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDb, type Db } from '../src/main/db'
import { initRefusal, ProjectService } from '../src/main/services/git'

let tmp: string
let dbFile: string
let db: Db

const sh = (cwd: string, ...args: string[]): string => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' })

function makeRepo(name: string): string {
  const repo = path.join(tmp, name)
  fs.mkdirSync(repo)
  sh(repo, 'init', '-q', '-b', 'main')
  sh(repo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init')
  return repo
}

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-projects-')))
  dbFile = path.join(tmp, 'index.db')
  db = openDb(dbFile)
})

afterEach(() => {
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('project pin', () => {
  it('pins a project with the current time', async () => {
    const projects = new ProjectService(db)
    const p = await projects.add(makeRepo('a'))
    expect(p.pinnedAt).toBeNull()
    const before = Date.now()
    projects.setPinned(p.id, true)
    const after = Date.now()
    const pinnedAt = projects.get(p.id).pinnedAt
    expect(pinnedAt).not.toBeNull()
    expect(pinnedAt!).toBeGreaterThanOrEqual(before)
    expect(pinnedAt!).toBeLessThanOrEqual(after)
  })

  it('unpins a project', async () => {
    const projects = new ProjectService(db)
    const p = await projects.add(makeRepo('a'))
    projects.setPinned(p.id, true)
    projects.setPinned(p.id, false)
    expect(projects.get(p.id).pinnedAt).toBeNull()
  })

  it('unknown id changes nothing', async () => {
    const projects = new ProjectService(db)
    const a = await projects.add(makeRepo('a'))
    const b = await projects.add(makeRepo('b'))
    projects.setPinned(b.id, true)
    const pinnedB = projects.get(b.id).pinnedAt
    projects.setPinned('missing', true)
    projects.setPinned('missing', false)
    expect(projects.list().map((p) => [p.id, p.pinnedAt])).toEqual([
      [a.id, null],
      [b.id, pinnedB]
    ])
  })

  it('pin survives reopening', async () => {
    const projects = new ProjectService(db)
    const a = await projects.add(makeRepo('a'))
    const b = await projects.add(makeRepo('b'))
    projects.setPinned(a.id, true)
    const pinnedA = projects.get(a.id).pinnedAt
    db.close()
    db = openDb(dbFile)
    const reopened = new ProjectService(db).list()
    expect(reopened.find((p) => p.id === a.id)?.pinnedAt).toBe(pinnedA)
    expect(reopened.find((p) => p.id === b.id)?.pinnedAt).toBeNull()
  })

  it('migrates an old database', () => {
    // Rebuild the database as the version before the pin: no pinned_at column, nor the sessions.background, projects.emoji, projects.principal_branch, scheduled tasks and remote devices tables added after it.
    const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
    db.exec('DROP TABLE remote_devices')
    db.exec('DROP TABLE task_runs')
    db.exec('DROP TABLE scheduled_tasks')
    db.exec('ALTER TABLE projects DROP COLUMN principal_branch')
    db.exec('ALTER TABLE projects DROP COLUMN emoji')
    db.exec('ALTER TABLE sessions DROP COLUMN background')
    db.exec('ALTER TABLE projects DROP COLUMN pinned_at')
    db.exec(`PRAGMA user_version = ${version - 6}`)
    db.prepare('INSERT INTO projects(id, name, repo_path, created_at, color) VALUES(?,?,?,?,?)').run('old', 'old', '/tmp/old', 1, '#0090ff')
    db.close()
    db = openDb(dbFile)
    const cols = (db.prepare('PRAGMA table_info(projects)').all() as { name: string }[]).map((c) => c.name)
    expect(cols).toContain('pinned_at')
    expect(cols).toContain('emoji')
    expect(cols).toContain('principal_branch')
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name)
    expect(tables).toContain('scheduled_tasks')
    expect(tables).toContain('task_runs')
    expect(tables).toContain('remote_devices')
    expect(new ProjectService(db).list()).toEqual([{ id: 'old', name: 'old', repoPath: '/tmp/old', createdAt: 1, color: '#0090ff', pinnedAt: null, emoji: null, principalBranch: null }])
  })
})

describe('adding a folder that is not a repository', () => {
  it('creates the repository and adds the project', async () => {
    const dir = path.join(tmp, 'plain')
    fs.mkdirSync(dir)
    const p = await new ProjectService(db).add(dir)
    expect(p).toMatchObject({ name: 'plain', repoPath: dir })
    expect(sh(dir, 'rev-parse', '--show-toplevel').trim()).toBe(dir)
    expect(new ProjectService(db).list().map((x) => x.repoPath)).toEqual([dir])
  })

  it('refuses to create a repository in the home folder', async () => {
    const home = path.join(tmp, 'home')
    fs.mkdirSync(home)
    await expect(new ProjectService(db).add(home, home)).rejects.toThrow(`Não vou criar um repositório git em ${home}: escolha uma pasta de projeto.`)
    expect(fs.existsSync(path.join(home, '.git'))).toBe(false)
    expect(new ProjectService(db).list()).toEqual([])
  })

  it('refuses the filesystem root, allows any other folder', () => {
    expect(initRefusal('/', '/Users/x')).toBe('Não vou criar um repositório git em /: escolha uma pasta de projeto.')
    expect(initRefusal('/Users/x/', '/Users/x')).toBe('Não vou criar um repositório git em /Users/x: escolha uma pasta de projeto.')
    expect(initRefusal('/Users/x/proj', '/Users/x')).toBeNull()
  })

  it('a missing folder still fails with git\'s error', async () => {
    const nope = path.join(tmp, 'nope')
    await expect(new ProjectService(db).add(nope)).rejects.toThrow(/cannot change to .*No such file or directory/)
    expect(fs.existsSync(nope)).toBe(false)
    expect(new ProjectService(db).list()).toEqual([])
  })

  it('refuses the home folder through a symlink', async () => {
    const home = path.join(tmp, 'home')
    fs.mkdirSync(home)
    const link = path.join(tmp, 'link')
    fs.symlinkSync(home, link)
    await expect(new ProjectService(db).add(link, home)).rejects.toThrow(`Não vou criar um repositório git em ${link}: escolha uma pasta de projeto.`)
    expect(fs.existsSync(path.join(home, '.git'))).toBe(false)
    expect(new ProjectService(db).list()).toEqual([])
  })

  it('refuses the home folder spelled in another letter case', async () => {
    const home = path.join(tmp, 'home')
    fs.mkdirSync(home)
    const upper = path.join(tmp, 'HOME')
    // Only meaningful where the file system ignores case (APFS default on macOS).
    if (!fs.existsSync(upper)) return
    await expect(new ProjectService(db).add(upper, home)).rejects.toThrow(`Não vou criar um repositório git em ${upper}: escolha uma pasta de projeto.`)
    expect(fs.existsSync(path.join(home, '.git'))).toBe(false)
  })
})
