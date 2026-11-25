/** Links the app hands to the system (browser, mail client); everything else is never opened. */
export function isExternalUrl(url: string): boolean {
  try {
    const u = new URL(url)
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.hostname !== ''
    if (u.protocol === 'mailto:') return u.pathname.trim() !== ''
    return false
  } catch {
    return false
  }
}

/** What the window does when something tries to navigate it: stay in the app, open outside, or nothing. */
export function navigationAction(url: string, appUrl: string): 'allow' | 'open' | 'block' {
  if (sameApp(url, appUrl)) return 'allow'
  return isExternalUrl(url) ? 'open' : 'block'
}

function sameApp(url: string, appUrl: string): boolean {
  try {
    const u = new URL(url)
    const app = new URL(appUrl)
    // Packaged app: only its own index.html; dev server: anything it serves.
    return app.protocol === 'file:' ? u.protocol === 'file:' && u.pathname === app.pathname : u.origin === app.origin
  } catch {
    return false
  }
}
