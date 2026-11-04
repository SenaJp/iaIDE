import { describe, expect, it } from 'vitest'
import {
  ENV_MASK,
  addVar,
  duplicateKeys,
  envProblem,
  insertedIndex,
  isEnvFileName,
  maskedLabel,
  parseEnv,
  quoteValue,
  removeLine,
  revealedAfterRemove,
  serializeEnv,
  setVar,
  sortEnvNames
} from '../src/shared/env'

const SAMPLE = [
  '# Banco',
  'DATABASE_URL=postgres://u:p@localhost/db',
  'export API_KEY="abc \\"x\\" def" # chave',
  "SINGLE='a b # not comment'",
  'EMPTY=',
  'PLAIN=value # inline',
  'MULTI="linha1',
  'linha2"',
  'ESC="a\\nb\\\\c"',
  '',
  'not a var line',
  ''
].join('\n')

const vars = (text: string): Record<string, string> =>
  Object.fromEntries(parseEnv(text).lines.flatMap((l) => (l.kind === 'var' ? [[l.key, l.value]] : [])))

const indexOf = (text: string, key: string): number => parseEnv(text).lines.findIndex((l) => l.kind === 'var' && l.key === key)

describe('env parsing and writing', () => {
  it('reads values like dotenv', () => {
    expect(vars(SAMPLE)).toEqual({
      DATABASE_URL: 'postgres://u:p@localhost/db',
      API_KEY: 'abc "x" def',
      SINGLE: 'a b # not comment',
      EMPTY: '',
      PLAIN: 'value',
      MULTI: 'linha1\nlinha2',
      ESC: 'a\nb\\c'
    })
    expect(parseEnv(SAMPLE).lines[indexOf(SAMPLE, 'API_KEY')]).toMatchObject({ exported: true })
  })

  it('untouched file round-trips byte for byte', () => {
    expect(serializeEnv(parseEnv(SAMPLE))).toBe(SAMPLE)
    const crlf = SAMPLE.replace(/\n/g, '\r\n')
    expect(serializeEnv(parseEnv(crlf))).toBe(crlf)
    expect(serializeEnv(parseEnv(''))).toBe('')
    expect(serializeEnv(parseEnv('A=1'))).toBe('A=1')
  })

  it('edits only the changed line', () => {
    const out = serializeEnv(setVar(parseEnv(SAMPLE), indexOf(SAMPLE, 'API_KEY'), { value: 'novo' }))
    expect(out).toBe(SAMPLE.replace('export API_KEY="abc \\"x\\" def" # chave', 'export API_KEY=novo # chave'))
    const renamed = serializeEnv(setVar(parseEnv(SAMPLE), indexOf(SAMPLE, 'PLAIN'), { key: 'OTHER' }))
    expect(renamed).toBe(SAMPLE.replace('PLAIN=value # inline', 'OTHER=value # inline'))
  })

  it('quotes unsafe values so they read back unchanged', () => {
    for (const v of ['simple', '', 'with space', 'has#hash', "it's", 'a"b', 'line1\nline2', 'back\\slash', ' lead', 'tab\there', "both ' and \""]) {
      const out = serializeEnv(addVar(parseEnv(''), 'K', v))
      expect(vars(out).K, JSON.stringify(v)).toBe(v)
    }
    expect(quoteValue('abc')).toBe('abc')
    expect(quoteValue('a b')).toBe("'a b'")
  })

  it('adds before the trailing newline', () => {
    const doc = addVar(parseEnv('A=1\n'), 'B', '2')
    expect(serializeEnv(doc)).toBe('A=1\nB=2\n')
    expect(serializeEnv(addVar(parseEnv('A=1'), 'B', '2'))).toBe('A=1\nB=2')
    expect(serializeEnv(removeLine(doc, 0))).toBe('B=2\n')
  })

  it('invalid name blocks save', () => {
    expect(envProblem(addVar(parseEnv('A=1'), '1BAD', 'x'))).toBe('Nome inválido: "1BAD"')
    expect(envProblem(addVar(parseEnv(''), '', 'x'))).toBe('Nome inválido: "(vazio)"')
    expect(envProblem(addVar(parseEnv(''), 'my-key', 'x'))).toBe('Nome inválido: "my-key"')
    expect(envProblem(addVar(parseEnv(''), '_ok.Name9', 'x'))).toBeNull()
  })

  it('duplicates warn only', () => {
    const doc = parseEnv('A=1\nB=1\nA=2')
    expect([...duplicateKeys(doc)]).toEqual(['A'])
    expect(envProblem(doc)).toBeNull()
  })

  it('unclosed quote stays untouched', () => {
    const t = 'A="open\nB=2'
    expect(serializeEnv(parseEnv(t))).toBe(t)
    expect(vars(t)).toEqual({ B: '2' })
  })
})

describe('env masking', () => {
  it('masked label hides length', () => {
    expect(ENV_MASK).toBe('••••••••')
    expect(maskedLabel('x')).toBe(ENV_MASK)
    expect(maskedLabel('a much longer secret value than eight')).toBe(ENV_MASK)
    expect(maskedLabel('')).toBe('vazio')
  })

  it('new row starts revealed', () => {
    const before = parseEnv('A=1\nB=2\n')
    const after = addVar(before, '', '')
    const at = insertedIndex(before, after)
    expect(after.lines[at]).toMatchObject({ kind: 'var', key: '' })
    const noNewline = parseEnv('A=1')
    expect(insertedIndex(noNewline, addVar(noNewline, '', ''))).toBe(1)
  })

  it('reveal follows removal', () => {
    // Lines 0, 2 and 4 revealed; removing line 1 drops nothing and shifts 2→1, 4→3.
    expect([...revealedAfterRemove(new Set([0, 2, 4]), 1)].sort()).toEqual([0, 1, 3])
    // Removing a revealed line forgets it.
    expect([...revealedAfterRemove(new Set([0, 2]), 2)]).toEqual([0])
  })
})

describe('env file names', () => {
  it('accepts .env and .env.<name> only', () => {
    for (const ok of ['.env', '.env.local', '.env.production.local', '.env.test_1', '.env.my-app']) expect(isEnvFileName(ok), ok).toBe(true)
    for (const bad of ['env', '.envrc', 'foo.env', '.env.', '.env..x', '.env/x', '../.env', '.env.a/b', '.env\n', ' .env', '.env.a b'])
      expect(isEnvFileName(bad), bad).toBe(false)
  })

  it('sorts .env first', () => {
    expect(sortEnvNames(['.env.local', '.env.example', '.env'])).toEqual(['.env', '.env.example', '.env.local'])
  })
})
