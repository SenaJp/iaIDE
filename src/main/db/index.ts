import { DatabaseSync } from 'node:sqlite'

const MIGRATIONS: string[] = [
  `
  CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    repo_path TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE worktree_meta (
    path TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    title TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE files (
    path TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    agent_id TEXT,
    size INTEGER NOT NULL DEFAULT 0,
    mtime INTEGER NOT NULL DEFAULT 0,
    offset INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    project_dir TEXT NOT NULL,
    file_path TEXT NOT NULL,
    cwd TEXT,
    git_branch TEXT,
    ai_title TEXT,
    first_prompt TEXT,
    pr_url TEXT,
    cli_cost REAL,
    started_at INTEGER,
    last_at INTEGER,
    prompt_count INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX sessions_cwd ON sessions(cwd);
  CREATE INDEX sessions_last ON sessions(last_at);
  CREATE TABLE usage (
    message_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    agent_id TEXT,
    ts INTEGER NOT NULL,
    model TEXT NOT NULL,
    input INTEGER NOT NULL,
    output INTEGER NOT NULL,
    cw5m INTEGER NOT NULL,
    cw1h INTEGER NOT NULL,
    cr INTEGER NOT NULL,
    cost REAL NOT NULL
  );
  CREATE INDEX usage_session ON usage(session_id, agent_id);
  CREATE INDEX usage_ts ON usage(ts);
  CREATE TABLE tool_calls (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    agent_id TEXT,
    ts INTEGER NOT NULL,
    name TEXT NOT NULL
  );
  CREATE INDEX tool_calls_session ON tool_calls(session_id, agent_id);
  CREATE TABLE subagents (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    agent_type TEXT,
    description TEXT,
    parent_tool_use_id TEXT,
    started_at INTEGER,
    last_at INTEGER
  );
  CREATE INDEX subagents_session ON subagents(session_id);
  CREATE TABLE decisions (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    ts INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    status TEXT
  );
  CREATE INDEX decisions_session ON decisions(session_id);
  CREATE TABLE kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  `ALTER TABLE projects ADD COLUMN color TEXT;`,
  // User-owned chat state; kept apart from the index tables so a rebuild never drops it.
  `CREATE TABLE chat_meta (
    session_id TEXT PRIMARY KEY,
    pinned_at INTEGER,
    title TEXT
  );`,
  // Worktrees created as "isolated": removed automatically once their work is committed and their terminals close.
  `ALTER TABLE worktree_meta ADD COLUMN ephemeral INTEGER NOT NULL DEFAULT 0;`,
  // Epoch ms the project was pinned to the top of the sidebar; null = not pinned.
  `ALTER TABLE projects ADD COLUMN pinned_at INTEGER;`,
  // 1 = a background session Claude Code started by itself (`sessionKind: "bg"`); kept out of the sidebar.
  `ALTER TABLE sessions ADD COLUMN background INTEGER NOT NULL DEFAULT 0;`,
  // Emoji shown left of the project name in the sidebar; null = none.
  `ALTER TABLE projects ADD COLUMN emoji TEXT;`,
  // Branch the user picked as the project's principal; null = detected automatically.
  `ALTER TABLE projects ADD COLUMN principal_branch TEXT;`,
  // Scheduled tasks (a prompt run in a folder on a schedule) and the chats each run opened; user-owned.
  `CREATE TABLE scheduled_tasks (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    cwd TEXT NOT NULL,
    prompt TEXT NOT NULL,
    schedule TEXT NOT NULL,
    skip_permissions INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    armed_at INTEGER NOT NULL,
    last_error TEXT
  );
  CREATE TABLE task_runs (
    session_id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES scheduled_tasks(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    started_at INTEGER NOT NULL
  );
  CREATE INDEX task_runs_task ON task_runs(task_id, started_at);`,
  `
  CREATE TABLE remote_devices (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    secret_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_seen INTEGER
  );`
]

export type Db = DatabaseSync

export function openDb(file: string): Db {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;')
  const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
  for (let v = version; v < MIGRATIONS.length; v++) {
    tx(db, () => {
      db.exec(MIGRATIONS[v])
      db.exec(`PRAGMA user_version = ${v + 1}`)
    })
  }
  return db
}

export function tx<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN')
  try {
    const r = fn()
    db.exec('COMMIT')
    return r
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

export function kvGet<T>(db: Db, key: string): T | null {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key) as { value: string } | undefined
  return row ? (JSON.parse(row.value) as T) : null
}

export function kvSet(db: Db, key: string, value: unknown): void {
  db.prepare('INSERT INTO kv(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    JSON.stringify(value)
  )
}
