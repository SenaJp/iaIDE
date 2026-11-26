import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDb, type Db } from '../src/main/db'
import { ProjectService } from '../src/main/services/git'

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
    // Rebuild the database as the version before the pin: no pinned_at column, nor the sessions.background, projects.emoji and projects.principal_branch added after it.
    const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
    db.exec('ALTER TABLE projects DROP COLUMN principal_branch')
    db.exec('ALTER TABLE projects DROP COLUMN emoji')
    db.exec('ALTER TABLE sessions DROP COLUMN background')
    db.exec('ALTER TABLE projects DROP COLUMN pinned_at')
    db.exec(`PRAGMA user_version = ${version - 4}`)
    db.prepare('INSERT INTO projects(id, name, repo_path, created_at, color) VALUES(?,?,?,?,?)').run('old', 'old', '/tmp/old', 1, '#0090ff')
    db.close()
    db = openDb(dbFile)
    const cols = (db.prepare('PRAGMA table_info(projects)').all() as { name: string }[]).map((c) => c.name)
    expect(cols).toContain('pinned_at')
    expect(cols).toContain('emoji')
    expect(cols).toContain('principal_branch')
    expect(new ProjectService(db).list()).toEqual([{ id: 'old', name: 'old', repoPath: '/tmp/old', createdAt: 1, color: '#0090ff', pinnedAt: null, emoji: null, principalBranch: null }])
  })
})
