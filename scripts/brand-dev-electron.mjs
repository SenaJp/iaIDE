// In dev, `electron-vite dev` runs the stock Electron.app, so macOS shows "Electron" and its logo in the
// Dock, the menu bar and every notification. Rebrand that bundle with our productName and resources/icon.png:
// the Dock and Notification Center read the bundle's folder name, so it is renamed too and electron's
// path.txt (which `require('electron')` resolves the binary from) is pointed at it.
// Runs on postinstall (a reinstall of electron restores the stock bundle) and via `npm run brand:dev`.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const root = path.join(import.meta.dirname, '..')
const NAME = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).productName
const electronDir = path.join(root, 'node_modules', 'electron')
const stock = path.join(electronDir, 'dist', 'Electron.app')
const bundle = path.join(electronDir, 'dist', `${NAME}.app`)
const icon = path.join(root, 'resources', 'icon.png')

if (process.platform !== 'darwin' || !fs.existsSync(icon)) process.exit(0)
const apps = fs.existsSync(path.dirname(stock)) ? fs.readdirSync(path.dirname(stock)).filter((e) => e.endsWith('.app')) : []
if (fs.existsSync(stock)) {
  // Fresh electron install: drop any bundle branded earlier and rename the stock one.
  for (const entry of apps) if (entry !== 'Electron.app') fs.rmSync(path.join(path.dirname(stock), entry), { recursive: true, force: true })
  fs.renameSync(stock, bundle)
} else if (!apps.includes(`${NAME}.app`) && apps.length === 1) {
  // productName changed since the last run: move the bundle branded under the old name.
  fs.renameSync(path.join(path.dirname(stock), apps[0]), bundle)
}
if (!fs.existsSync(bundle)) process.exit(0)
fs.writeFileSync(path.join(electronDir, 'path.txt'), `${NAME}.app/Contents/MacOS/Electron`)

const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'ignore' })

try {
  const plist = path.join(bundle, 'Contents', 'Info.plist')
  for (const key of ['CFBundleName', 'CFBundleDisplayName']) {
    try {
      run('/usr/libexec/PlistBuddy', ['-c', `Set :${key} ${NAME}`, plist])
    } catch {
      run('/usr/libexec/PlistBuddy', ['-c', `Add :${key} string ${NAME}`, plist])
    }
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iaide-icon-'))
  const iconset = path.join(tmp, 'icon.iconset')
  fs.mkdirSync(iconset)
  for (const size of [16, 32, 128, 256, 512]) {
    run('sips', ['-z', String(size), String(size), icon, '--out', path.join(iconset, `icon_${size}x${size}.png`)])
    run('sips', ['-z', String(size * 2), String(size * 2), icon, '--out', path.join(iconset, `icon_${size}x${size}@2x.png`)])
  }
  run('iconutil', ['-c', 'icns', iconset, '-o', path.join(bundle, 'Contents', 'Resources', 'electron.icns')])
  fs.rmSync(tmp, { recursive: true, force: true })

  // Editing Info.plist breaks the ad-hoc signature; Apple Silicon refuses to launch it unsigned.
  run('codesign', ['--force', '--sign', '-', bundle])
  // Make Finder/Dock/Notification Center pick up the new name and icon instead of the cached ones.
  run('/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister', ['-f', bundle])
  console.log(`[brand] Electron de dev agora aparece como ${NAME}`)
} catch (e) {
  console.warn('[brand] não consegui rebrandear o Electron.app de dev:', e.message)
}
