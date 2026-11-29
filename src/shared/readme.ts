// What the project view shows of a README: kept pure so the cleanup is unit-tested.

/** README file names tried at the project root, in this order, matched without case. */
export const README_NAMES = ['readme.md', 'readme.markdown', 'readme']

/** Bytes read from a README at most. */
export const README_MAX = 256 * 1024

const LINKED_IMAGE = /\[!\[([^\]]*)\]\([^)]*\)\]\([^)]*\)/g
const IMAGE = /!\[([^\]]*)\]\([^)]*\)/g
const HTML_IMAGE = /<img\b[^>]*>/gi
const HTML_TAG = /<\/?[a-z][^>]*>/gi
const HTML_COMMENT = /<!--.*?-->/g
const TITLE = /^#\s+(.*?)\s*#*\s*$/
const HTML_TITLE = /^\s*<h1\b[^>]*>(.*?)<\/h1>\s*$/i
const ALT = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i

/** `fn` applied to the line outside inline code spans, so `<repo>` in backticks stays as written. */
function outsideCode(line: string, fn: (s: string) => string): string {
  return line
    .split(/(`+[^`]*`+)/)
    .map((part, i) => (i % 2 ? part : fn(part)))
    .join('')
}

/** HTML the markdown renderer would print as text: images become their alt text, other tags and comments go. */
function withoutHtml(text: string): string {
  return text
    .replace(HTML_COMMENT, '')
    .replace(HTML_IMAGE, (tag) => {
      const m = ALT.exec(tag)
      return m ? (m[1] ?? m[2]) : ''
    })
    .replace(HTML_TAG, '')
}

/** A line made only of images (badges, logos), links around them and HTML wrappers. */
function badgeLine(line: string): boolean {
  if (!/!\[|<img\b/i.test(line)) return false
  return line.replace(LINKED_IMAGE, '').replace(IMAGE, '').replace(HTML_IMAGE, '').replace(HTML_TAG, '').trim() === ''
}

/**
 * The README without what the header already shows or cannot show: the first title (`# x` or `<h1>x</h1>`) when it is the
 * project's name, lines made only of badges or images, HTML tags (images become their alt text). Code is left as it is.
 * Null when nothing is left.
 */
export function readmeIntro(md: string, name: string): string | null {
  const out: string[] = []
  let fence = false
  let titleSeen = false
  for (const line of md.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    if (fence || /^\s*(```|~~~)/.test(line)) {
      out.push(line)
      continue
    }
    const title = TITLE.exec(line) ?? HTML_TITLE.exec(line)
    if (title && !titleSeen) {
      titleSeen = true
      if (withoutHtml(title[1]).trim().toLowerCase() === name.trim().toLowerCase()) continue
    }
    if (badgeLine(line)) continue
    const text = outsideCode(line, (part) => withoutHtml(part.replace(LINKED_IMAGE, '$1').replace(IMAGE, '$1')))
    // A line that held only tags (`<p align="center">`, `</div>`) goes; a line that was blank stays blank.
    if (text.trim() === '' && line.trim() !== '') continue
    out.push(text)
  }
  const text = out.join('\n').replace(/^\s*\n/, '').trim()
  return text === '' ? null : text
}
