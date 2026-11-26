import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDb, type Db } from '../src/main/db'
import { ProjectService } from '../src/main/services/git'

let tmp: string
let repo: string
let dbFile: string
let db: Db
let projects: ProjectService
let id: string

const sh = (cwd: string, ...args: string[]): string =>
  execFileSync('git', ['-C', cwd, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { encoding: 'utf8' })

beforeEach(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-principal-')))
  repo = path.join(tmp, 'demo')
  fs.mkdirSync(repo)
  sh(repo, 'init', '-q', '-b', 'main')
  sh(repo, 'commit', '-q', '--allow-empty', '-m', 'init')
  sh(repo, 'branch', 'master')
  dbFile = path.join(tmp, 'index.db')
  db = openDb(dbFile)
  projects = new ProjectService(db)
  id = (await projects.add(repo)).id
})

afterEach(() => {
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

const chosen = (p: ProjectService = projects): string | null => p.get(id).principalBranch

describe('principal choice', () => {
  it('a new project has no choice', () => {
    expect(chosen()).toBeNull()
  })

  it('saves a local branch', async () => {
    await projects.setPrincipal(id, 'master')
    expect(chosen()).toBe('master')
  })

  it('clears the choice', async () => {
    await projects.setPrincipal(id, 'master')
    await projects.setPrincipal(id, null)
    expect(chosen()).toBeNull()
  })

  it('refuses a non-local branch', async () => {
    await projects.setPrincipal(id, 'master')
    // A remote-tracking ref only: `origin/staging` exists, `refs/heads/staging` does not.
    sh(repo, 'update-ref', 'refs/remotes/origin/staging', 'HEAD')
    for (const name of ['nope', 'staging', 'origin/staging', '-x', '']) {
      await expect(projects.setPrincipal(id, name)).rejects.toThrow(`Branch local não encontrada: ${name}`)
    }
    expect(chosen()).toBe('master')
  })

  it('survives a reopened database', async () => {
    await projects.setPrincipal(id, 'master')
    db.close()
    db = openDb(dbFile)
    expect(chosen(new ProjectService(db))).toBe('master')
  })
})
