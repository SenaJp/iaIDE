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
let projects: ProjectService
let id: string

beforeEach(async () => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-badge-')))
  const repo = path.join(tmp, 'demo')
  fs.mkdirSync(repo)
  execFileSync('git', ['-C', repo, 'init', '-q', '-b', 'main'])
  dbFile = path.join(tmp, 'index.db')
  db = openDb(dbFile)
  projects = new ProjectService(db)
  id = (await projects.add(repo)).id
})

afterEach(() => {
  db.close()
  fs.rmSync(tmp, { recursive: true, force: true })
})

const emojiOf = (p: ProjectService): string | null => p.get(id).emoji

describe('project emoji', () => {
  it('a new project has no emoji', () => {
    expect(emojiOf(projects)).toBeNull()
  })

  it('saves the first emoji grapheme', () => {
    projects.setEmoji(id, '🇧🇷abc')
    expect(emojiOf(projects)).toBe('🇧🇷')
  })

  it('clears the emoji', () => {
    projects.setEmoji(id, '🚀')
    projects.setEmoji(id, null)
    expect(emojiOf(projects)).toBeNull()
  })

  it('emoji persists in the database', () => {
    projects.setEmoji(id, '🛠️')
    db.close()
    db = openDb(dbFile)
    expect(emojiOf(new ProjectService(db))).toBe('🛠️')
  })

  it('refuses a non-emoji and keeps the previous', () => {
    projects.setEmoji(id, '🎨')
    expect(() => projects.setEmoji(id, 'abc')).toThrow('Emoji inválido')
    expect(() => projects.setEmoji(id, '')).toThrow('Emoji inválido')
    expect(emojiOf(projects)).toBe('🎨')
  })
})
