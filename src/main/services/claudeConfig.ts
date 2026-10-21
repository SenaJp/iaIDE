// Effective Claude Code configuration for a directory: MCP servers, skills, hooks, permissions, plugins.
// Never surfaces env values or headers (they routinely contain secrets).
import fs from 'node:fs'
import path from 'node:path'
import type { ClaudeConfigView, HookInfo, McpScope, McpServerInfo, SkillInfo } from '@shared/types'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any

function readJson(file: string): Json | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

function redactUrl(u: string): string {
  try {
    const url = new URL(u)
    url.username = ''
    url.password = ''
    url.search = url.search ? '?…' : ''
    return url.toString()
  } catch {
    return u
  }
}

function mcpEntries(servers: Json, scope: McpScope, source: string, isEnabled: (name: string) => boolean): McpServerInfo[] {
  if (!servers || typeof servers !== 'object') return []
  return Object.entries(servers).map(([name, s]: [string, Json]) => {
    const transport = s?.type ?? (s?.url ? 'http' : 'stdio')
    const target = s?.url ? redactUrl(s.url) : [s?.command, ...(Array.isArray(s?.args) ? s.args : [])].filter(Boolean).join(' ')
    return { name, scope, source, transport, target, enabled: isEnabled(name) }
  })
}

function frontmatterDescription(file: string): string {
  try {
    const head = fs.readFileSync(file, 'utf8').slice(0, 4000)
    const fm = head.match(/^---\n([\s\S]*?)\n---/)
    const lines = fm?.[1].split('\n') ?? []
    const i = lines.findIndex((l) => /^description:/.test(l))
    if (i < 0) return ''
    let value = lines[i].replace(/^description:\s*/, '')
    if (/^[>|][-+]?$/.test(value.trim()) || value.trim() === '') {
      // YAML block scalar: gather the indented continuation lines.
      const rest: string[] = []
      for (const l of lines.slice(i + 1)) {
        if (!/^\s+\S/.test(l)) break
        rest.push(l.trim())
      }
      value = rest.join(' ')
    }
    return value.replace(/^["']|["']$/g, '').slice(0, 300)
  } catch {
    return ''
  }
}

function skillsIn(dir: string, scope: SkillInfo['scope'], prefix = ''): SkillInfo[] {
  let names: string[] = []
  try {
    names = fs.readdirSync(dir)
  } catch {
    return []
  }
  const out: SkillInfo[] = []
  for (const n of names) {
    const file = path.join(dir, n, 'SKILL.md')
    if (fs.existsSync(file)) out.push({ name: prefix + n, scope, path: file, description: frontmatterDescription(file) })
  }
  return out
}

function hooksFrom(settings: Json, source: string): HookInfo[] {
  const out: HookInfo[] = []
  for (const [event, entries] of Object.entries(settings?.hooks ?? {})) {
    for (const e of (entries as Json[]) ?? []) {
      for (const h of e?.hooks ?? []) {
        out.push({ event, matcher: e?.matcher ?? '', command: h?.command ?? h?.type ?? '', source })
      }
    }
  }
  return out
}

export function readClaudeConfig(claudeHome: string, claudeJsonPath: string, cwd: string | null): ClaudeConfigView {
  const userSettingsPath = path.join(claudeHome, 'settings.json')
  const settingsFiles = [userSettingsPath]
  if (cwd) settingsFiles.push(path.join(cwd, '.claude', 'settings.json'), path.join(cwd, '.claude', 'settings.local.json'))
  const settings = settingsFiles.map((f) => ({ file: f, data: readJson(f) }))
  const merged: Json = {}
  for (const s of settings) if (s.data) Object.assign(merged, s.data)

  const claudeJson = readJson(claudeJsonPath) ?? {}
  const projectEntry: Json = cwd ? (claudeJson.projects?.[cwd] ?? {}) : {}

  const disabled = new Set<string>([...(projectEntry.disabledMcpServers ?? [])])
  const enabledJson = new Set<string>([...(merged.enabledMcpjsonServers ?? []), ...(projectEntry.enabledMcpjsonServers ?? [])])
  const disabledJson = new Set<string>([...(merged.disabledMcpjsonServers ?? []), ...(projectEntry.disabledMcpjsonServers ?? [])])
  const allJson = merged.enableAllProjectMcpServers === true

  const mcpServers: McpServerInfo[] = [
    ...mcpEntries(claudeJson.mcpServers, 'user', claudeJsonPath, (n) => !disabled.has(n)),
    ...mcpEntries(projectEntry.mcpServers, 'local', `${claudeJsonPath} → projects[cwd]`, (n) => !disabled.has(n))
  ]
  if (cwd) {
    const mcpJson = path.join(cwd, '.mcp.json')
    mcpServers.push(
      ...mcpEntries(readJson(mcpJson)?.mcpServers, 'project', mcpJson, (n) => !disabledJson.has(n) && (allJson || enabledJson.has(n)))
    )
  }

  // Plugins: enabled set from settings, install paths from installed_plugins.json.
  const enabledPlugins: Record<string, boolean> = merged.enabledPlugins ?? {}
  const installed: Json = readJson(path.join(claudeHome, 'plugins', 'installed_plugins.json'))?.plugins ?? {}
  const plugins = Object.keys({ ...installed, ...enabledPlugins }).map((name) => ({ name, enabled: enabledPlugins[name] === true }))

  const skills: SkillInfo[] = [...skillsIn(path.join(claudeHome, 'skills'), 'user')]
  if (cwd) skills.push(...skillsIn(path.join(cwd, '.claude', 'skills'), 'project'))
  for (const p of plugins) {
    if (!p.enabled) continue
    const install: string | undefined = installed[p.name]?.[0]?.installPath
    if (!install) continue
    const short = p.name.split('@')[0]
    skills.push(...skillsIn(path.join(install, 'skills'), 'plugin', `${short}:`))
    const pj = readJson(path.join(install, '.mcp.json'))?.mcpServers ?? readJson(path.join(install, '.claude-plugin', 'plugin.json'))?.mcpServers
    mcpServers.push(...mcpEntries(pj, 'plugin', p.name, () => true))
  }

  const hooks = settings.flatMap((s) => (s.data ? hooksFrom(s.data, s.file) : []))
  const perms = (k: string): string[] => [...new Set(settings.flatMap((s) => s.data?.permissions?.[k] ?? []))] as string[]

  return {
    cwd,
    mcpServers,
    skills,
    hooks,
    permissions: { allow: perms('allow'), deny: perms('deny'), ask: perms('ask'), defaultMode: merged.permissions?.defaultMode ?? null },
    plugins,
    model: merged.model ?? null,
    settingsFiles: settingsFiles.map((f) => ({ path: f, exists: fs.existsSync(f) }))
  }
}
