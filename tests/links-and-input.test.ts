import { describe, expect, it } from 'vitest'
import { isExternalUrl, navigationAction } from '../src/shared/links'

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
  })

  it('window navigation', () => {
    const dev = 'http://localhost:5173/'
    const prod = 'file:///Applications/IAide.app/Contents/Resources/app.asar/out/renderer/index.html'
    // Inside the app: reloads and hash changes stay.
    expect(navigationAction('http://localhost:5173/', dev)).toBe('allow')
    expect(navigationAction('http://localhost:5173/index.html#x', dev)).toBe('allow')
    expect(navigationAction(prod, prod)).toBe('allow')
    expect(navigationAction(prod + '#x', prod)).toBe('allow')
    // Outside: http(s) and mailto open in the system, the rest is blocked.
    expect(navigationAction('https://github.com/x', dev)).toBe('open')
    expect(navigationAction('http://localhost:3000/', dev)).toBe('open')
    expect(navigationAction('mailto:a@b.c', prod)).toBe('open')
    expect(navigationAction('https://github.com/x', prod)).toBe('open')
    expect(navigationAction('file:///etc/passwd', prod)).toBe('block')
    expect(navigationAction('file:///etc/passwd', dev)).toBe('block')
    expect(navigationAction('javascript:alert(1)', dev)).toBe('block')
    expect(navigationAction('not a url', dev)).toBe('block')
  })
})
