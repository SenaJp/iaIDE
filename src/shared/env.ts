/** Only these names are listed, read or written: `.env`, `.env.local`, `.env.production.local`… */
export const ENV_FILE_RE = /^\.env(\.[A-Za-z0-9_-]+)*$/

export const ENV_KEY_RE = /^[A-Za-z_][A-Za-z0-9_.]*$/

/** Shown instead of a hidden value; fixed length so it never hints at the secret's size. */
export const ENV_MASK = '••••••••'

/**
 * One logical line of a .env file. `raw` is the original text (may span several lines for a multi-line quoted value);
 * a var whose `raw` is null was edited and is rewritten on save. Everything else is written back untouched.
 */
export type EnvLine =
  | { kind: 'var'; key: string; value: string; exported: boolean; trail: string; raw: string | null }
  | { kind: 'other'; raw: string }

export interface EnvDoc {
  lines: EnvLine[]
  eol: '\n' | '\r\n'
}

const ASSIGN = /^\s*(export\s+)?([A-Za-z_][A-Za-z0-9_.]*)\s*=\s*(.*)$/

export function isEnvFileName(name: string): boolean {
  return ENV_FILE_RE.test(name)
}

export function isValidKey(key: string): boolean {
  return ENV_KEY_RE.test(key)
}

export function parseEnv(text: string): EnvDoc {
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const rows = text.split(/\r?\n/)
  const lines: EnvLine[] = []
  for (let i = 0; i < rows.length; i++) {
    const m = ASSIGN.exec(rows[i])
    if (!m) {
      lines.push({ kind: 'other', raw: rows[i] })
      continue
    }
    const [, exp, key, rest] = m
    const q = rest[0]
    if (q === '"' || q === "'") {
      // Quoted value: find the closing quote, possibly on a later line.
      let body = rest.slice(1)
      let end = closingQuote(body, q)
      let j = i
      while (end < 0 && j + 1 < rows.length) {
        j++
        body += '\n' + rows[j]
        end = closingQuote(body, q)
      }
      if (end < 0) {
        // Never closed: keep the line as-is rather than guess.
        lines.push({ kind: 'other', raw: rows[i] })
        continue
      }
      const inner = body.slice(0, end)
      lines.push({
        kind: 'var',
        key,
        value: q === '"' ? unescapeDouble(inner) : inner,
        exported: !!exp,
        trail: body.slice(end + 1),
        raw: rows.slice(i, j + 1).join(eol)
      })
      i = j
      continue
    }
    const hash = rest.search(/\s#/)
    const value = (hash >= 0 ? rest.slice(0, hash) : rest).trimEnd()
    lines.push({ kind: 'var', key, value, exported: !!exp, trail: rest.slice(value.length), raw: rows[i] })
  }
  return { lines, eol }
}

function closingQuote(s: string, q: string): number {
  for (let i = 0; i < s.length; i++) {
    if (q === '"' && s[i] === '\\') i++
    else if (s[i] === q) return i
  }
  return -1
}

function unescapeDouble(s: string): string {
  return s.replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c === 'r' ? '\r' : c === 't' ? '\t' : c))
}

/** Value as written after `=`: bare when safe, otherwise quoted so dotenv reads it back unchanged. */
export function quoteValue(v: string): string {
  if (/^[^\s#"'\\`]*$/.test(v)) return v
  if (!v.includes("'") && !/[\r\n]/.test(v)) return `'${v}'`
  return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r')}"`
}

export function serializeEnv(doc: EnvDoc): string {
  return doc.lines
    .map((l) => {
      if (l.kind === 'other' || l.raw !== null) return l.raw
      return `${l.exported ? 'export ' : ''}${l.key}=${quoteValue(l.value)}${l.trail}`
    })
    .join(doc.eol)
}

export function setVar(doc: EnvDoc, index: number, patch: { key?: string; value?: string }): EnvDoc {
  const lines = doc.lines.map((l, i) => (i === index && l.kind === 'var' ? { ...l, ...patch, raw: null } : l))
  return { ...doc, lines }
}

export function removeLine(doc: EnvDoc, index: number): EnvDoc {
  return { ...doc, lines: doc.lines.filter((_, i) => i !== index) }
}

/** Append a variable before the file's trailing blank line, so the final newline stays put. */
export function addVar(doc: EnvDoc, key: string, value: string): EnvDoc {
  const line: EnvLine = { kind: 'var', key, value, exported: false, trail: '', raw: null }
  const lines = [...doc.lines]
  const last = lines[lines.length - 1]
  if (last && last.kind === 'other' && last.raw === '') lines.splice(lines.length - 1, 0, line)
  else lines.push(line)
  return { ...doc, lines }
}

export function duplicateKeys(doc: EnvDoc): Set<string> {
  const seen = new Set<string>()
  const dup = new Set<string>()
  for (const l of doc.lines) {
    if (l.kind !== 'var') continue
    if (seen.has(l.key)) dup.add(l.key)
    seen.add(l.key)
  }
  return dup
}

/** Why the doc can't be saved from the table view, or null when it can. Duplicates only warn. */
export function envProblem(doc: EnvDoc): string | null {
  for (const l of doc.lines) if (l.kind === 'var' && !isValidKey(l.key)) return `Nome inválido: "${l.key || '(vazio)'}"`
  return null
}

/** `.env` first, then the rest alphabetically. */
export function sortEnvNames(names: string[]): string[] {
  return [...names].sort((a, b) => (a === '.env' ? -1 : b === '.env' ? 1 : a.localeCompare(b)))
}

/** Text shown in place of a hidden value. */
export function maskedLabel(value: string): string {
  return value === '' ? 'vazio' : ENV_MASK
}

/** Revealed line indexes after removing line `index`: it drops out and the lines below shift up. */
export function revealedAfterRemove(revealed: Set<number>, index: number): Set<number> {
  return new Set([...revealed].filter((i) => i !== index).map((i) => (i > index ? i - 1 : i)))
}

/** Index of the line `addVar` inserted, comparing the doc before and after. */
export function insertedIndex(before: EnvDoc, after: EnvDoc): number {
  return after.lines.findIndex((l, i) => l !== before.lines[i])
}
