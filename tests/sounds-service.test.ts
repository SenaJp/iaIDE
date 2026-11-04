import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { UserSounds, resolveSoundPath } from '../src/main/services/sounds'
import { SOUND_PRESETS, resolveSound, soundOptions } from '../src/shared/sounds'

const MB = 1024 * 1024

describe('resolveSoundPath', () => {
  const dir = '/data/sounds'

  it('maps the user host to the sounds folder', () => {
    expect(resolveSoundPath('iaide-sound://user/meu-som-0a1b2c3d.mp3', dir)).toBe(path.join(dir, 'meu-som-0a1b2c3d.mp3'))
    expect(resolveSoundPath('iaide-sound://user/a%20b.wav', dir)).toBeNull()
  })

  it('refuses traversal, separators, bad extensions and unknown hosts', () => {
    for (const bad of [
      'iaide-sound://user/%2e%2e%2fsecret.mp3',
      'iaide-sound://user/..%2Fsecret.mp3',
      'iaide-sound://user/a%2Fb.mp3',
      'iaide-sound://user/a%5Cb.mp3',
      'iaide-sound://user/notes.txt',
      'iaide-sound://user/mp3',
      'iaide-sound://preset/chime.mp3',
      'iaide-bg://user/x.mp3',
      'file:///etc/passwd',
      'iaide-sound://user/',
      'not a url'
    ]) {
      expect(resolveSoundPath(bad, dir), bad).toBeNull()
    }
  })
})

describe('UserSounds', () => {
  let dir: string
  let src: string
  let store: UserSounds
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-sounds-'))
    src = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-src-'))
    store = new UserSounds(path.join(dir, 'sounds'))
  })
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
    fs.rmSync(src, { recursive: true, force: true })
  })

  const write = (name: string, bytes: number, fill = 7): string => {
    const file = path.join(src, name)
    fs.writeFileSync(file, new Uint8Array(bytes).fill(fill))
    return file
  }

  it('imports an allowed file up to 5 MB and lists it as an option', () => {
    expect(store.list()).toEqual([])
    const names = ['Meu Som.MP3', 'a.wav', 'b.ogg', 'c.m4a', 'd.aac', 'e.aiff'].map((n, i) => store.importFile(write(n, i === 0 ? 5 * MB : 10, i)))
    expect(names[0]).toMatch(/^meu-som-[0-9a-f]{8}\.mp3$/)
    expect(fs.readFileSync(path.join(store.dir, names[0])).length).toBe(5 * MB)
    for (const n of names) expect(store.exists(n)).toBe(true)
    // Every import is kept.
    expect(store.list()).toEqual([...names].sort())
    expect(soundOptions(store.list()).find((o) => o.value === `file:${names[0]}`)?.label).toBe('meu-som')
  })

  it('rejects other types and big files', () => {
    expect(() => store.importFile(write('song.flac', 10))).toThrow('Escolha um som mp3, wav, ogg, m4a, aac ou aiff')
    expect(() => store.importFile(write('notes.txt', 10))).toThrow('Escolha um som mp3, wav, ogg, m4a, aac ou aiff')
    expect(() => store.importFile(write('mp3', 10))).toThrow('Escolha um som mp3, wav, ogg, m4a, aac ou aiff')
    expect(() => store.importFile(write('big.wav', 5 * MB + 1))).toThrow('O som passa de 5 MB')
    expect(store.list()).toEqual([])
  })

  it('remove deletes the file and its events fall back to the default', () => {
    const keep = store.importFile(write('fica.wav', 10, 1))
    const name = store.importFile(write('sai.mp3', 10, 2))
    expect(resolveSound(`file:${name}`, 'stop', store.list())).toEqual({ kind: 'file', name })
    store.remove(name)
    expect(fs.existsSync(path.join(store.dir, name))).toBe(false)
    expect(store.exists(name)).toBe(false)
    expect(store.list()).toEqual([keep])
    expect(resolveSound(`file:${name}`, 'stop', store.list())).toEqual({ kind: 'preset', preset: SOUND_PRESETS.find((p) => p.id === 'soft') })
    expect(resolveSound(`file:${name}`, 'attention', store.list())).toEqual({ kind: 'preset', preset: SOUND_PRESETS.find((p) => p.id === 'chime') })
    // A name that could leave the folder is ignored.
    fs.writeFileSync(path.join(dir, 'outside.mp3'), 'x')
    store.remove('../outside.mp3')
    expect(fs.existsSync(path.join(dir, 'outside.mp3'))).toBe(true)
  })
})
