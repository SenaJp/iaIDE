import { describe, expect, it } from 'vitest'
import {
  ENV_MASK,
  addVar,
  duplicateKeys,
  envProblem,
  addedIndex,
  isEnvFileName,
  maskedLabel,
  parseEnv,
  quoteValue,
  removeLine,
  restoreEol,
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
  'HASH=x#y',
  'EMPTY_C= # só comentário',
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
      ESC: 'a\nb\\c',
      HASH: 'x#y',
      EMPTY_C: ''
    })
    expect(parseEnv(SAMPLE).lines[indexOf(SAMPLE, 'API_KEY')]).toMatchObject({ exported: true })
  })

  it('untouched file round-trips byte for byte', () => {
    expect(serializeEnv(parseEnv(SAMPLE))).toBe(SAMPLE)
    const crlf = SAMPLE.replace(/\n/g, '\r\n')
    expect(serializeEnv(parseEnv(crlf))).toBe(crlf)
    const mixed = 'A=1\r\nB=2\nM="x\r\ny"\n# c\r\n'
    expect(serializeEnv(parseEnv(mixed))).toBe(mixed)
    expect(serializeEnv(parseEnv(''))).toBe('')
    expect(serializeEnv(parseEnv('A=1'))).toBe('A=1')
  })

  it('edits only the changed line', () => {
    const out = serializeEnv(setVar(parseEnv(SAMPLE), indexOf(SAMPLE, 'API_KEY'), { value: 'novo' }))
    expect(out).toBe(SAMPLE.replace('export API_KEY="abc \\"x\\" def" # chave', 'export API_KEY=novo # chave'))
    const renamed = serializeEnv(setVar(parseEnv(SAMPLE), indexOf(SAMPLE, 'PLAIN'), { key: 'OTHER' }))
    expect(renamed).toBe(SAMPLE.replace('PLAIN=value # inline', 'OTHER=value # inline'))
    // Emptying a value keeps its comment a comment, and filling an empty one keeps it too.
    const emptied = serializeEnv(setVar(parseEnv(SAMPLE), indexOf(SAMPLE, 'PLAIN'), { value: '' }))
    expect(vars(emptied).PLAIN).toBe('')
    expect(emptied).toContain('PLAIN= # inline')
    const filled = serializeEnv(setVar(parseEnv(SAMPLE), indexOf(SAMPLE, 'EMPTY_C'), { value: 'v' }))
    expect(filled).toContain('EMPTY_C=v # só comentário')
    // Editing a CRLF line keeps its CRLF and every other line's ending.
    const mixed = 'A=1\r\nB=2\nC=3\n'
    expect(serializeEnv(setVar(parseEnv(mixed), 0, { value: '9' }))).toBe('A=9\r\nB=2\nC=3\n')
  })

  it('quotes unsafe values so they read back unchanged', () => {
    for (const v of ['simple', '', 'with space', 'has#hash', "it's", 'a"b', 'line1\nline2', 'back\\slash', ' lead', 'tab\there', "both ' and \""]) {
      const out = serializeEnv(addVar(parseEnv(''), 'K', v))
      expect(vars(out).K, JSON.stringify(v)).toBe(v)
    }
    expect(quoteValue('abc')).toBe('abc')
    expect(quoteValue('')).toBe('')
    expect(quoteValue('a b')).toBe("'a b'")
    expect(quoteValue('a#b')).toBe("'a#b'")
    expect(quoteValue('a"b')).toBe("'a\"b'")
    expect(quoteValue('a\\b')).toBe("'a\\b'")
    expect(quoteValue("it's")).toBe('"it\'s"')
    expect(quoteValue('l1\nl2')).toBe('"l1\\nl2"')
    expect(quoteValue('a`b')).toBe("'a`b'")
  })

  it('adds before the trailing newline', () => {
    const doc = addVar(parseEnv('A=1\n'), 'B', '2')
    expect(serializeEnv(doc)).toBe('A=1\nB=2\n')
    expect(serializeEnv(addVar(parseEnv('A=1'), 'B', '2'))).toBe('A=1\nB=2')
    expect(serializeEnv(addVar(parseEnv('A=1\r\n'), 'B', '2'))).toBe('A=1\r\nB=2\r\n')
    expect(serializeEnv(addVar(parseEnv(''), 'B', '2'))).toBe('B=2\n')
    expect(serializeEnv(removeLine(doc, 0))).toBe('B=2\n')
    expect(serializeEnv(removeLine(parseEnv('A=1\nB=2'), 1))).toBe('A=1')
  })

  it('text mode keeps line endings byte for byte', () => {
    const crlf = 'A=1\r\n# c\r\nB=2\r\n'
    // A textarea hands back the same text with LF only.
    expect(restoreEol(crlf.replace(/\r\n/g, '\n'), crlf)).toBe(crlf)
    expect(restoreEol('A=1\n# c\nB=2\nC=3\n', crlf)).toBe('A=1\r\n# c\r\nB=2\r\nC=3\r\n')
    const mixed = 'A=1\r\nB=2\n'
    expect(restoreEol('A=1\nB=2\n', mixed)).toBe(mixed)
    expect(restoreEol('A=1\nB=2', 'A=1\nB=2')).toBe('A=1\nB=2')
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
    for (const t of ['A=1\nB=2\n', 'A=1', '', '# c\nA=1\r\n']) {
      const before = parseEnv(t)
      const after = addVar(before, 'NEW', '')
      expect(after.lines[addedIndex(before)], JSON.stringify(t)).toMatchObject({ kind: 'var', key: 'NEW', raw: null })
    }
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
