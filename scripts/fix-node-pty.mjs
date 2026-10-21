// node-pty's prebuilt `spawn-helper` ships without the executable bit on some installs,
// which makes every spawn fail with "posix_spawnp failed". Restore it.
import fs from 'node:fs'
import path from 'node:path'

const dir = path.join(import.meta.dirname, '..', 'node_modules', 'node-pty', 'prebuilds')
if (fs.existsSync(dir)) {
  for (const arch of fs.readdirSync(dir)) {
    const helper = path.join(dir, arch, 'spawn-helper')
    if (fs.existsSync(helper)) fs.chmodSync(helper, 0o755)
  }
}
