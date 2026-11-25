import { describe, expect, it } from 'vitest'
import { isExternalUrl, navigationAction } from '../src/shared/links'
import { handleOptionKey, optionChar } from '../src/renderer/src/features/terminal/optionKey'
import { withUtf8Locale } from '../src/main/services/pty'

describe('links', () => {
  it('external url schemes', () => {
    expect(isExternalUrl('http://example.com')).toBe(true)
    expect(isExternalUrl('https://example.com/a?b=1#c')).toBe(true)
    expect(isExternalUrl('HTTPS://EXAMPLE.COM')).toBe(true)
    expect(isExternalUrl('mailto:ti@example.com')).toBe(true)
    expect(isExternalUrl('file:///etc/passwd')).toBe(false)
    expect(isExternalUrl('javascript:alert(1)')).toBe(false)
    expect(isExternalUrl('about:blank')).toBe(false)
    expect(isExternalUrl('vscode://file/x')).toBe(false)
  })

  it('empty url', () => {
    expect(isExternalUrl('')).toBe(false)
    expect(isExternalUrl('https://')).toBe(false)
    expect(isExternalUrl('mailto:')).toBe(false)
    expect(isExternalUrl('https:// ')).toBe(false)
    expect(isExternalUrl('https:///')).toBe(false)
    expect(isExternalUrl('mailto: ')).toBe(false)
  })

  it('window navigation', () => {
    const dev = 'http://localhost:5173/'
    const prod = 'file:///Applications/IAide.app/Contents/Resources/app.asar/out/renderer/index.html'
    // Inside the app: reloads and hash changes stay.
    expect(navigationAction('http://localhost:5173/', dev)).toBe('allow')
    expect(navigationAction('http://localhost:5173/index.html#x', dev)).toBe('allow')
    expect(navigationAction(prod, prod)).toBe('allow')
    expect(navigationAction(prod + '#x', prod)).toBe('allow')
    // Outside: http(s) opens in the browser, the rest is blocked.
    expect(navigationAction('https://github.com/x', dev)).toBe('open')
    expect(navigationAction('http://localhost:3000/', dev)).toBe('open')
    expect(navigationAction('https://github.com/x', prod)).toBe('open')
    expect(navigationAction('file:///etc/passwd', prod)).toBe('block')
    expect(navigationAction('file:///etc/passwd', dev)).toBe('block')
    expect(navigationAction('javascript:alert(1)', dev)).toBe('block')
    expect(navigationAction('not a url', dev)).toBe('block')
  })

  it('mailto navigation', () => {
    expect(navigationAction('mailto:a@b.c', 'http://localhost:5173/')).toBe('open')
    expect(navigationAction('mailto:', 'http://localhost:5173/')).toBe('block')
  })
})

// What Chromium on macOS reports for a keydown: `key` is the character the layout produced.
const key = (k: string, mods: { alt?: boolean; meta?: boolean; ctrl?: boolean; shift?: boolean } = {}, type = 'keydown') => ({
  type,
  key: k,
  altKey: mods.alt ?? false,
  metaKey: mods.meta ?? false,
  ctrlKey: mods.ctrl ?? false,
  shiftKey: mods.shift ?? false
})

describe('terminal option key', () => {
  it('option c sends the cedilla', () => {
    expect(optionChar(key('ç', { alt: true }))).toBe('ç')
    expect(optionChar(key('Ç', { alt: true, shift: true }))).toBe('Ç')
    // The terminal types it and xterm stops, so no ESC c follows.
    const sent: string[] = []
    expect(handleOptionKey(key('ç', { alt: true }), (d) => sent.push(d))).toBe(false)
    expect(handleOptionKey(key('Ç', { alt: true, shift: true }), (d) => sent.push(d))).toBe(false)
    expect(sent).toEqual(['ç', 'Ç'])
  })

  it('option meta kept for everything else', () => {
    expect(optionChar(key('π', { alt: true }))).toBeNull() // Option+P: claude model picker
    expect(optionChar(key('†', { alt: true }))).toBeNull() // Option+T: claude thinking toggle
    expect(optionChar(key('ArrowLeft', { alt: true }))).toBeNull()
    expect(optionChar(key('ArrowRight', { alt: true }))).toBeNull()
    expect(optionChar(key('Dead', { alt: true }))).toBeNull() // Option+E
    expect(optionChar(key('¡', { alt: true }))).toBeNull() // Option+1
    expect(optionChar(key('c', { alt: true }))).toBeNull()
    // Not an Option combo: xterm handles it as today.
    expect(optionChar(key('ç'))).toBeNull()
    expect(optionChar(key('ç', { alt: true, meta: true }))).toBeNull()
    expect(optionChar(key('ç', { alt: true, ctrl: true }))).toBeNull()
    expect(optionChar(key('ç', { alt: true }, 'keyup'))).toBeNull()
    // xterm keeps the key and nothing is typed by us.
    const sent: string[] = []
    expect(handleOptionKey(key('π', { alt: true }), (d) => sent.push(d))).toBe(true)
    expect(handleOptionKey(key('ArrowLeft', { alt: true }), (d) => sent.push(d))).toBe(true)
    expect(sent).toEqual([])
  })
})

describe('pty locale', () => {
  it('utf-8 locale', () => {
    expect(withUtf8Locale({ HOME: '/h' })).toEqual({ HOME: '/h', LANG: 'en_US.UTF-8' })
    expect(withUtf8Locale({ LANG: 'pt_BR.UTF-8' })).toEqual({ LANG: 'pt_BR.UTF-8' })
    expect(withUtf8Locale({ LANG: 'C' })).toEqual({ LANG: 'en_US.UTF-8' })
    expect(withUtf8Locale({ LC_ALL: 'pt_BR.UTF-8' })).toEqual({ LC_ALL: 'pt_BR.UTF-8' })
    expect(withUtf8Locale({ LC_CTYPE: 'UTF-8', LANG: 'C' })).toEqual({ LC_CTYPE: 'UTF-8', LANG: 'C' })
    expect(withUtf8Locale({ LANG: 'pt_BR.utf8' })).toEqual({ LANG: 'pt_BR.utf8' })
  })

  it('lc_all c', () => {
    expect(withUtf8Locale({ LC_ALL: 'C' })).toEqual({ LANG: 'en_US.UTF-8' })
    expect(withUtf8Locale({ LC_ALL: 'C', LANG: 'C' })).toEqual({ LANG: 'en_US.UTF-8' })
    // A UTF-8 LANG underneath is what the user wants once the override is gone.
    expect(withUtf8Locale({ LC_ALL: 'C', LANG: 'pt_BR.UTF-8' })).toEqual({ LANG: 'pt_BR.UTF-8' })
    expect(withUtf8Locale({ LC_CTYPE: 'POSIX', LANG: 'pt_BR.UTF-8' })).toEqual({ LANG: 'pt_BR.UTF-8' })
  })
})
