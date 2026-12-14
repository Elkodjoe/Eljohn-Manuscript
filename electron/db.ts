import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'
import os from 'os'
import crypto from 'crypto'

export const ROOT = path.join(os.homedir(), 'EljohnManuscript')
export const PROJECTS_DIR = path.join(ROOT, 'projects')
export const BACKUPS_DIR = path.join(ROOT, 'backups')

export function ensureDirs() {
  fs.mkdirSync(PROJECTS_DIR, { recursive: true })
  fs.mkdirSync(BACKUPS_DIR, { recursive: true })
}

export function uid(): string {
  return crypto.randomBytes(8).toString('hex') + Date.now().toString(36)
}

export function slugify(title: string): string {
  const s = (title || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return s || 'project'
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS projects(
  id TEXT PRIMARY KEY, title TEXT, author TEXT, subtitle TEXT,
  created_at TEXT, updated_at TEXT, current_stage TEXT, word_goal INTEGER,
  isbn TEXT DEFAULT '', copyright TEXT DEFAULT '',
  check_cover INTEGER DEFAULT 0, check_title INTEGER DEFAULT 0,
  check_chapters INTEGER DEFAULT 0, check_proofed INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS chapters(
  id TEXT PRIMARY KEY, project_id TEXT, title TEXT, order_index INTEGER,
  content_md TEXT, word_count INTEGER, status TEXT, created_at TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS versions(
  id TEXT PRIMARY KEY, chapter_id TEXT, content_md TEXT, created_at TEXT, label TEXT
);
CREATE TABLE IF NOT EXISTS research(
  id TEXT PRIMARY KEY, project_id TEXT, title TEXT, content TEXT,
  source TEXT, tags TEXT, linked_chapter TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS glossary(
  id TEXT PRIMARY KEY, project_id TEXT, term TEXT, definition TEXT
);
CREATE TABLE IF NOT EXISTS comments(
  id TEXT PRIMARY KEY, chapter_id TEXT, text TEXT, anchor_text TEXT,
  resolved INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS tracked_changes(
  id TEXT PRIMARY KEY, chapter_id TEXT, old_text TEXT, new_text TEXT,
  status TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS publishing(
  id TEXT PRIMARY KEY, project_id TEXT, format TEXT, status TEXT, notes TEXT, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS activity(
  id TEXT PRIMARY KEY, project_id TEXT, action TEXT, created_at TEXT
);
`

const dbs = new Map<string, Database.Database>()

export function projectDir(id: string): string {
  return path.join(PROJECTS_DIR, id)
}

export function openProjectDb(id: string, title?: string): Database.Database {
  const existing = dbs.get(id)
  if (existing) return existing
  const dir = projectDir(id)
  if (!fs.existsSync(dir)) {
    if (!title) throw new Error('Project folder not found: ' + id)
    fs.mkdirSync(dir, { recursive: true })
    fs.mkdirSync(path.join(dir, 'exports'), { recursive: true })
  }
  const db = new Database(path.join(dir, 'project.db'))
  db.pragma('journal_mode = WAL')
  db.exec(SCHEMA)
  dbs.set(id, db)
  return db
}

export function closeProjectDb(id: string) {
  const db = dbs.get(id)
  if (db) { db.close(); dbs.delete(id) }
}

export function closeAllDbs() {
  for (const [id, db] of dbs) { try { db.close() } catch { /* ignore */ } dbs.delete(id) }
}

export function listProjects(): any[] {
  ensureDirs()
  const out: any[] = []
  for (const name of fs.readdirSync(PROJECTS_DIR)) {
    const dbPath = path.join(PROJECTS_DIR, name, 'project.db')
    if (!fs.existsSync(dbPath)) continue
    try {
      const db = new Database(dbPath, { readonly: true })
      const row = db.prepare('SELECT * FROM projects LIMIT 1').get() as any
      db.close()
      if (row) {
        row.folder = name
        out.push(row)
      }
    } catch { /* skip corrupt */ }
  }
  out.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
  return out
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function countWords(t: string): number {
  const m = (t || '').trim().match(/\S+/g)
  return m ? m.length : 0
}

export function logActivity(db: Database.Database, projectId: string, action: string) {
  db.prepare('INSERT INTO activity(id,project_id,action,created_at) VALUES(?,?,?,?)')
    .run(uid(), projectId, action, nowIso())
  db.prepare('UPDATE projects SET updated_at=? WHERE id=?').run(nowIso(), projectId)
}

export function createProject(title: string, author: string, subtitle: string, wordGoal: number, stage: string, createdAt?: string): any {
  ensureDirs()
  const id = slugify(title) + '-' + uid().slice(0, 6)
  const db = openProjectDb(id, title)
  const t = createdAt || nowIso()
  db.prepare(`INSERT INTO projects(id,title,author,subtitle,created_at,updated_at,current_stage,word_goal)
    VALUES(?,?,?,?,?,?,?,?)`).run(id, title, author || '', subtitle || '', t, t, stage || 'drafting', wordGoal || 50000)
  logActivity(db, id, 'Project created: ' + title)
  return getProject(id)
}

export function getProject(id: string): any {
  const db = openProjectDb(id)
  const project = db.prepare('SELECT * FROM projects WHERE id=?').get(id) as any
  if (!project) throw new Error('Project not found: ' + id)
  const chapters = db.prepare('SELECT * FROM chapters WHERE project_id=? ORDER BY order_index').all(id)
  return { project, chapters }
}
