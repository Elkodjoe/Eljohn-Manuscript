import { app, BrowserWindow, ipcMain, dialog, shell, clipboard, Menu, MenuItem } from 'electron'
import path from 'path'
import fs from 'fs'
import { lookupWord, lookupSynonyms } from './dict'
import {
  ensureDirs, listProjects, createProject, getProject, openProjectDb, closeProjectDb, closeAllDbs,
  projectDir, uid, nowIso, countWords, logActivity, ROOT,
  recordWordHistory, getTracker,
} from './db'
import {
  buildDocx, buildPrintHtml, bookToMarkdown, buildJsonDump,
  createBackup, listBackups, restoreBackup, pruneBackups,
  chapterDisplayNumbers, findDuplicates, buildQaReport, validateBackup, buildTxt, buildHealthReport, restoreChapterFromBuffer,
  readMarkdownFolder, parseImportFile, importRows, exportProjectZip,
} from './exporters'
import { buildEpub } from './epub'

let win: BrowserWindow | null = null
let lastOpenProjectId: string | null = null

// Dev utility: `electron . --capture-screenshots` captures UI shots into docs/images then quits.
async function captureScreenshots(win: BrowserWindow) {
  const outDir = path.join(__dirname, '..', 'docs', 'images')
  fs.mkdirSync(outDir, { recursive: true })
  win.webContents.setBackgroundThrottling(false)
  const snap = async (name: string) => {
    win!.show()
    win!.focus()
    if (!win!.webContents.isPainting()) {
      await new Promise<void>(res => {
        win!.webContents.once('paint', () => res())
        win!.webContents.invalidate()
        setTimeout(res, 2000)
      })
    }
    const img = await win!.webContents.capturePage()
    fs.writeFileSync(path.join(outDir, name), img.toPNG())
  }
  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
  const click = (js: string) => win.webContents.executeJavaScript(js).catch(() => {})
  const waitFor = (js: string, timeoutMs = 10000) => win.webContents.executeJavaScript(
    `new Promise(res => { const t0 = Date.now(); const iv = setInterval(() => { try { if (${js}) { clearInterval(iv); res(true) } } catch {} if (Date.now() - t0 > ${timeoutMs}) { clearInterval(iv); res(false) } }, 100) })`
  ).catch(() => false)
  try {
    await sleep(3000)
    await click(`document.querySelector('.sidebar .item .item-main')?.click()`)
    await waitFor(`!!document.querySelector('.chapterlist')`)
    await snap('dashboard.png')
    await win.webContents.executeJavaScript(`!!document.querySelector('.chapterlist .item .item-main') && (document.querySelector('.chapterlist .item .item-main').click(), true)`)
    await waitFor(`!!document.querySelector('textarea.editor')`)
    await sleep(500)
    await snap('editor.png')
    await click(`[...document.querySelectorAll('.tabs .tab')].find(b => b.textContent === 'Tracker')?.click()`)
    await waitFor(`document.querySelector('.tabs .tab.active')?.textContent === 'Tracker'`)
    await sleep(500)
    await snap('tracker.png')
  } catch (err) {
    console.log('[capture] failed:', (err as Error).message)
  }
  app.quit()
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860,
    icon: path.join(process.resourcesPath || path.join(__dirname, '..', 'assets'), 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false,
      spellcheck: true,
    },
  })
  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL)
  else win.loadFile(path.join(__dirname, '../dist/index.html'))
  win.webContents.on('console-message', (_e, level, message, line, source) => {
    console.log(`[renderer:${level}] ${message} (${source}:${line})`)
  })
  win.webContents.on('render-process-gone', (_e, details) => {
    console.error('[renderer-gone]', JSON.stringify(details))
  })
  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error('[did-fail-load]', code, desc, url)
  })
  if (process.argv.includes('--capture-screenshots')) captureScreenshots(win)
  // Word-like right-click menu with spellcheck suggestions
  win.webContents.on('context-menu', (_e, params) => {
    const menu = new Menu()
    if (params.misspelledWord) {
      for (const s of params.dictionarySuggestions.slice(0, 5)) {
        menu.append(new MenuItem({
          label: s,
          click: () => win!.webContents.replaceMisspelling(s),
        }))
      }
      menu.append(new MenuItem({ type: 'separator' }))
    }
    const can = (role: any) => menu.append(new MenuItem({ role, enabled: role === 'undo' ? params.editFlags.canUndo : role === 'redo' ? params.editFlags.canRedo : role === 'cut' ? params.editFlags.canCut : role === 'copy' ? params.editFlags.canCopy : role === 'paste' ? params.editFlags.canPaste : true } as any))
    can('undo'); can('redo')
    menu.append(new MenuItem({ type: 'separator' }))
    can('cut'); can('copy'); can('paste'); can('selectAll')
    menu.popup()
  })
}

function db(pid: string) {
  return openProjectDb(pid)
}

app.whenReady().then(async () => {
  ensureDirs()
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
  setupAutoUpdate()
})

// Auto-update via GitHub Releases (electron-updater). Silent check, download in
// background, user is asked before restart. Dev mode is skipped.
function setupAutoUpdate() {
  if (!app.isPackaged) return
  const { autoUpdater } = require('electron-updater') as typeof import('electron-updater')
  autoUpdater.autoDownload = true
  autoUpdater.on('update-downloaded', (info) => {
    if (!win) return
    dialog.showMessageBox(win, {
      type: 'info',
      title: 'Update ready',
      message: `Eljohn Manuscript ${info.version} is ready to install.`,
      detail: 'It will be applied the next time you restart the app. Restart now?',
      buttons: ['Restart now', 'Later'],
      defaultId: 0,
      cancelId: 1,
    }).then(({ response }) => {
      if (response === 0) { autoUpdater.quitAndInstall(); app.quit() }
    })
  })
  autoUpdater.on('error', (err) => {
    console.log('[updater] check failed (offline or no release):', err.message)
  })
  setTimeout(() => { autoUpdater.checkForUpdates().catch(() => {}) }, 5000)
}
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })

// Auto-backup on close: keep last 20
app.on('before-quit', () => {
  if (lastOpenProjectId) {
    try { createBackup(lastOpenProjectId, 'auto') } catch { /* best effort */ }
  }
  closeAllDbs()
})

// ---------- projects ----------

ipcMain.handle('projects:list', () => listProjects())

ipcMain.handle('projects:create', (_e, title: string, author: string, subtitle: string) => {
  ensureDirs()
  const p = createProject(title || 'Untitled', author || '', subtitle || '', 50000, 'drafting')
  return p
})

ipcMain.handle('projects:open', (_e, pid: string) => {
  const result = getProject(pid)
  lastOpenProjectId = pid
  logActivity(db(pid), pid, 'Project opened')
  return result
})

ipcMain.handle('projects:update', (_e, pid: string, patch: any) => {
  const d = db(pid)
  const allowed = ['title', 'author', 'subtitle', 'current_stage', 'word_goal', 'isbn', 'copyright',
    'check_cover', 'check_title', 'check_chapters', 'check_proofed', 'daily_goal', 'page_settings']
  const sets: string[] = []
  const vals: any[] = []
  for (const k of allowed) {
    if (patch[k] !== undefined) { sets.push(`${k}=?`); vals.push(patch[k]) }
  }
  if (sets.length) {
    sets.push('updated_at=?'); vals.push(nowIso(), pid)
    d.prepare(`UPDATE projects SET ${sets.join(', ')} WHERE id=?`).run(...vals)
  }
  return getProject(pid)
})

ipcMain.handle('projects:delete', async (_e, pid: string) => {
  closeProjectDb(pid)
  const dir = projectDir(pid)
  if (fs.existsSync(dir)) await shell.trashItem(dir)
  if (lastOpenProjectId === pid) lastOpenProjectId = null
  return true
})

ipcMain.handle('projects:rootPath', () => ROOT)

// ---------- one-click import (Dashboard / welcome screen) ----------

// Import into the given project, or create one named after the folder/file.
// If a project had to be created and the import fails, the created project is removed —
// a failed import never leaves an empty project behind.
async function importIntoTarget(pid: string | null, label: string, rows: { title: string; content: string; kind?: string }[]) {
  let createdId: string | null = null
  let targetPid = pid
  if (!targetPid) {
    const title = label.replace(/\.(md|json|zip)$/i, '').trim() || 'Imported Book'
    createdId = String((createProject(title, '', '', 50000, 'drafting') as any).project.id)
    targetPid = createdId
  }
  try {
    const res = importRows(targetPid, rows, label)
    return { ...res, projectId: targetPid, created: !!createdId }
  } catch (err) {
    if (createdId) {
      try { closeProjectDb(createdId); await shell.trashItem(projectDir(createdId)) } catch { /* best effort */ }
    }
    throw err
  }
}

ipcMain.handle('import:markdownFolder', async (_e, pid: string | null) => {
  const r = await dialog.showOpenDialog(win!, {
    title: 'Choose the folder that contains your Markdown chapters',
    properties: ['openDirectory'],
  })
  if (r.canceled || !r.filePaths[0]) return null
  const folder = r.filePaths[0]
  const rows = readMarkdownFolder(folder)
  return importIntoTarget(pid, path.basename(folder), rows)
})

ipcMain.handle('import:eljohnFile', async (_e, pid: string | null) => {
  const r = await dialog.showOpenDialog(win!, {
    title: 'Choose an Eljohn project JSON or backup ZIP',
    properties: ['openFile'],
    filters: [{ name: 'Eljohn project (JSON or ZIP)', extensions: ['json', 'zip'] }],
  })
  if (r.canceled || !r.filePaths[0]) return null
  const file = r.filePaths[0]
  const rows = parseImportFile(file)
  return importIntoTarget(pid, path.basename(file), rows)
})

// ---------- chapters ----------

ipcMain.handle('chapters:create', (_e, pid: string, title: string, kind?: string, volumeId?: string, content?: string) => {
  const d = db(pid)
  const max = d.prepare('SELECT COALESCE(MAX(order_index),-1) m FROM chapters WHERE project_id=?').get(pid) as any
  const id = uid()
  const chKind = kind === 'front' || kind === 'appendix' || kind === 'back' ? kind : 'chapter'
  d.prepare(`INSERT INTO chapters(id,project_id,title,order_index,content_md,word_count,status,created_at,updated_at,kind,volume_id)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(id, pid, title || `Chapter ${(max.m as number) + 2}`, (max.m as number) + 1,
    content || '', countWords(content || ''), 'draft', nowIso(), nowIso(), chKind, volumeId || '')
  logActivity(d, pid, (chKind === 'chapter' ? 'Chapter added: ' : chKind + ' added: ') + (title || ''))
  return d.prepare('SELECT * FROM chapters WHERE id=?').get(id)
})

ipcMain.handle('chapters:update', (_e, pid: string, chapterId: string, patch: any) => {
  const d = db(pid)
  const ch = d.prepare('SELECT * FROM chapters WHERE id=?').get(chapterId) as any
  if (!ch) throw new Error('Chapter not found')
  const sets: string[] = []
  const vals: any[] = []

  // Version protection: keep prior content before overwriting (rate-limited)
  if (patch.content_md !== undefined && patch.content_md !== ch.content_md) {
    const last = d.prepare('SELECT * FROM versions WHERE chapter_id=? ORDER BY created_at DESC LIMIT 1').get(chapterId) as any
    const differsFromLast = !last || last.content_md !== ch.content_md
    const oldEnough = !last || (Date.now() - new Date(last.created_at).getTime()) > 60000
    if (differsFromLast && oldEnough) {
      d.prepare('INSERT INTO versions(id,chapter_id,content_md,created_at,label) VALUES(?,?,?,?,?)')
        .run(uid(), chapterId, ch.content_md, nowIso(), 'autosave — before edit')
    }
    sets.push('content_md=?', 'word_count=?')
    vals.push(patch.content_md, countWords(patch.content_md))
  }  for (const k of ['title', 'status', 'kind', 'volume_id']) {
    if (patch[k] !== undefined) { sets.push(`${k}=?`); vals.push(patch[k]) }
  }
  if (sets.length) {
    sets.push('updated_at=?'); vals.push(nowIso(), chapterId)
    d.prepare(`UPDATE chapters SET ${sets.join(', ')} WHERE id=?`).run(...vals)
    d.prepare('UPDATE projects SET updated_at=? WHERE id=?').run(nowIso(), pid)
    if (patch.content_md !== undefined) {
      const typedDelta = countWords(patch.content_md) - (ch.word_count || 0)
      recordWordHistory(db(pid), pid, typedDelta)
    }
  }
  return d.prepare('SELECT * FROM chapters WHERE id=?').get(chapterId)
})

ipcMain.handle('chapters:delete', (_e, pid: string, chapterId: string) => {
  const d = db(pid)
  const ch = d.prepare('SELECT * FROM chapters WHERE id=?').get(chapterId) as any
  if (ch) {
    d.prepare('INSERT INTO versions(id,chapter_id,content_md,created_at,label) VALUES(?,?,?,?,?)')
      .run(uid(), chapterId, ch.content_md, nowIso(), 'Before delete: ' + ch.title)
  }
  d.prepare('DELETE FROM chapters WHERE id=?').run(chapterId)
  d.prepare('DELETE FROM comments WHERE chapter_id=?').run(chapterId)
  d.prepare('DELETE FROM tracked_changes WHERE chapter_id=?').run(chapterId)
  logActivity(d, pid, 'Chapter deleted')
  return true
})

ipcMain.handle('chapters:reorder', (_e, pid: string, ids: string[]) => {
  const d = db(pid)
  const stmt = d.prepare('UPDATE chapters SET order_index=? WHERE id=?')
  const tx = d.transaction(() => {
    ids.forEach((id, i) => stmt.run(i, id))
  })
  tx()
  return d.prepare('SELECT * FROM chapters WHERE project_id=? ORDER BY order_index').all(pid)
})

// ---------- empty-chapter recovery: restore ONE chapter from a JSON dump or backup ZIP ----------

ipcMain.handle('chapters:restoreFromData', (_e, pid: string, chapterId: string, fileName: string, dataB64: string, pickIndex?: number) => {
  const buf = Buffer.from(dataB64, 'base64')
  return restoreChapterFromBuffer(pid, chapterId, fileName, buf, pickIndex)
})

// ---------- sections (volumes / parts) ----------

ipcMain.handle('sections:list', (_e, pid: string) =>
  db(pid).prepare('SELECT * FROM sections WHERE project_id=? ORDER BY order_index').all(pid))

ipcMain.handle('sections:create', (_e, pid: string, title: string, kind: string) => {
  const d = db(pid)
  const max = d.prepare('SELECT COALESCE(MAX(order_index),-1) m FROM sections WHERE project_id=?').get(pid) as any
  const id = uid()
  d.prepare('INSERT INTO sections(id,project_id,title,kind,order_index,created_at) VALUES(?,?,?,?,?,?)')
    .run(id, pid, title || 'Volume', kind === 'part' ? 'part' : 'volume', (max.m as number) + 1, nowIso())
  logActivity(d, pid, (kind === 'part' ? 'Part' : 'Volume') + ' added: ' + (title || ''))
  return d.prepare('SELECT * FROM sections WHERE id=?').get(id)
})

ipcMain.handle('sections:update', (_e, pid: string, sectionId: string, patch: any) => {
  const d = db(pid)
  const sets: string[] = []
  const vals: any[] = []
  for (const k of ['title', 'order_index']) {
    if (patch[k] !== undefined) { sets.push(`${k}=?`); vals.push(patch[k]) }
  }
  if (sets.length) d.prepare(`UPDATE sections SET ${sets.join(', ')} WHERE id=?`).run(...vals, sectionId)
  return d.prepare('SELECT * FROM sections WHERE id=?').get(sectionId)
})

ipcMain.handle('sections:delete', (_e, pid: string, sectionId: string) => {
  const d = db(pid)
  d.prepare('UPDATE chapters SET volume_id=? WHERE volume_id=?').run('', sectionId)
  d.prepare('DELETE FROM sections WHERE id=?').run(sectionId)
  return true
})

ipcMain.handle('sections:reorder', (_e, pid: string, ids: string[]) => {
  const d = db(pid)
  const stmt = d.prepare('UPDATE sections SET order_index=? WHERE id=?')
  d.transaction(() => { ids.forEach((id, i) => stmt.run(i, id)) })()
  return d.prepare('SELECT * FROM sections WHERE project_id=? ORDER BY order_index').all(pid)
})

// ---------- versions ----------

ipcMain.handle('versions:create', (_e, pid: string, chapterId: string, label: string) => {
  const d = db(pid)
  const ch = d.prepare('SELECT * FROM chapters WHERE id=?').get(chapterId) as any
  if (!ch) throw new Error('Chapter not found')
  const id = uid()
  d.prepare('INSERT INTO versions(id,chapter_id,content_md,created_at,label) VALUES(?,?,?,?,?)')
    .run(id, chapterId, ch.content_md, nowIso(), label || ch.title + ' — manual save')
  logActivity(d, pid, 'Version saved: ' + ch.title)
  return d.prepare('SELECT * FROM versions WHERE id=?').get(id)
})

ipcMain.handle('versions:list', (_e, pid: string, chapterId: string) => {
  return db(pid).prepare('SELECT * FROM versions WHERE chapter_id=? ORDER BY created_at DESC').all(chapterId)
})

ipcMain.handle('versions:restore', (_e, pid: string, versionId: string) => {
  const d = db(pid)
  const v = d.prepare('SELECT * FROM versions WHERE id=?').get(versionId) as any
  if (!v) throw new Error('Version not found')
  const ch = d.prepare('SELECT * FROM chapters WHERE id=?').get(v.chapter_id) as any
  if (ch) {
    d.prepare('INSERT INTO versions(id,chapter_id,content_md,created_at,label) VALUES(?,?,?,?,?)')
      .run(uid(), ch.id, ch.content_md, nowIso(), 'Before restore')
  }
  d.prepare('UPDATE chapters SET content_md=?, word_count=?, updated_at=? WHERE id=?')
    .run(v.content_md, countWords(v.content_md), nowIso(), v.chapter_id)
  recordWordHistory(db(pid), pid, 0)
  logActivity(d, pid, 'Version restored')
  return d.prepare('SELECT * FROM chapters WHERE id=?').get(v.chapter_id)
})

// ---------- research ----------

ipcMain.handle('research:list', (_e, pid: string) =>
  db(pid).prepare('SELECT * FROM research WHERE project_id=? ORDER BY created_at DESC').all(pid))

ipcMain.handle('research:add', (_e, pid: string, r: any) => {
  const d = db(pid)
  const id = uid()
  d.prepare(`INSERT INTO research(id,project_id,title,content,source,tags,linked_chapter,created_at)
    VALUES(?,?,?,?,?,?,?,?)`).run(id, pid, r.title || 'Untitled note', r.content || '', r.source || '',
    Array.isArray(r.tags) ? r.tags.join(',') : (r.tags || ''), r.linked_chapter || null, nowIso())
  logActivity(d, pid, 'Research note added')
  return d.prepare('SELECT * FROM research WHERE id=?').get(id)
})

ipcMain.handle('research:update', (_e, pid: string, id: string, patch: any) => {
  const d = db(pid)
  const allowed = ['title', 'content', 'source', 'tags', 'linked_chapter']
  const sets: string[] = []
  const vals: any[] = []
  for (const k of allowed) {
    if (patch[k] !== undefined) { sets.push(`${k}=?`); vals.push(Array.isArray(patch[k]) ? patch[k].join(',') : patch[k]) }
  }
  if (sets.length) { vals.push(id); d.prepare(`UPDATE research SET ${sets.join(', ')} WHERE id=?`).run(...vals) }
  return d.prepare('SELECT * FROM research WHERE id=?').get(id)
})

ipcMain.handle('research:delete', (_e, pid: string, id: string) => {
  db(pid).prepare('DELETE FROM research WHERE id=?').run(id)
  return true
})

// ---------- glossary ----------

ipcMain.handle('glossary:list', (_e, pid: string) =>
  db(pid).prepare('SELECT * FROM glossary WHERE project_id=? ORDER BY term COLLATE NOCASE').all(pid))

ipcMain.handle('glossary:add', (_e, pid: string, term: string, definition: string) => {
  const d = db(pid)
  const id = uid()
  d.prepare('INSERT INTO glossary(id,project_id,term,definition) VALUES(?,?,?,?)').run(id, pid, term, definition || '')
  return d.prepare('SELECT * FROM glossary WHERE id=?').get(id)
})

ipcMain.handle('glossary:delete', (_e, pid: string, id: string) => {
  db(pid).prepare('DELETE FROM glossary WHERE id=?').run(id)
  return true
})

// ---------- comments ----------

ipcMain.handle('comments:list', (_e, pid: string) =>
  db(pid).prepare(`SELECT c.* FROM comments c JOIN chapters ch ON ch.id=c.chapter_id
    WHERE ch.project_id=? ORDER BY c.created_at DESC`).all(pid))

ipcMain.handle('comments:add', (_e, pid: string, chapterId: string, text: string, anchorText: string) => {
  const d = db(pid)
  const id = uid()
  d.prepare('INSERT INTO comments(id,chapter_id,text,anchor_text,resolved,created_at) VALUES(?,?,?,?,0,?)')
    .run(id, chapterId, text, anchorText || '', nowIso())
  logActivity(d, pid, 'Comment added')
  return d.prepare('SELECT * FROM comments WHERE id=?').get(id)
})

ipcMain.handle('comments:resolve', (_e, pid: string, id: string, resolved: boolean) => {
  db(pid).prepare('UPDATE comments SET resolved=? WHERE id=?').run(resolved ? 1 : 0, id)
  return true
})

ipcMain.handle('comments:delete', (_e, pid: string, id: string) => {
  db(pid).prepare('DELETE FROM comments WHERE id=?').run(id)
  return true
})

// ---------- tracked changes ----------

ipcMain.handle('tracked:list', (_e, pid: string) =>
  db(pid).prepare(`SELECT t.* FROM tracked_changes t JOIN chapters ch ON ch.id=t.chapter_id
    WHERE ch.project_id=? ORDER BY t.created_at DESC`).all(pid))

ipcMain.handle('tracked:add', (_e, pid: string, chapterId: string, oldText: string, newText: string) => {
  const d = db(pid)
  const id = uid()
  d.prepare('INSERT INTO tracked_changes(id,chapter_id,old_text,new_text,status,created_at) VALUES(?,?,?,?,?,?)')
    .run(id, chapterId, oldText, newText, 'pending', nowIso())
  logActivity(d, pid, 'Edit suggested')
  return d.prepare('SELECT * FROM tracked_changes WHERE id=?').get(id)
})

ipcMain.handle('tracked:setStatus', (_e, pid: string, id: string, status: string, apply: boolean) => {
  const d = db(pid)
  const tc = d.prepare('SELECT * FROM tracked_changes WHERE id=?').get(id) as any
  if (!tc) throw new Error('Tracked change not found')
  if (apply && status === 'accepted') {
    const ch = d.prepare('SELECT * FROM chapters WHERE id=?').get(tc.chapter_id) as any
    if (ch && tc.old_text && ch.content_md.includes(tc.old_text)) {
      const updated = ch.content_md.replace(tc.old_text, tc.new_text)
      d.prepare('INSERT INTO versions(id,chapter_id,content_md,created_at,label) VALUES(?,?,?,?,?)')
        .run(uid(), ch.id, ch.content_md, nowIso(), 'Before accepted edit')
      d.prepare('UPDATE chapters SET content_md=?, word_count=?, updated_at=? WHERE id=?')
        .run(updated, countWords(updated), nowIso(), ch.id)
      recordWordHistory(db(pid), pid, countWords(updated) - (ch.word_count || 0))
    }
  }
  d.prepare('UPDATE tracked_changes SET status=? WHERE id=?').run(status, id)
  logActivity(d, pid, 'Edit ' + status)
  return true
})

ipcMain.handle('tracked:delete', (_e, pid: string, id: string) => {
  db(pid).prepare('DELETE FROM tracked_changes WHERE id=?').run(id)
  return true
})

// ---------- publishing ----------

ipcMain.handle('publishing:list', (_e, pid: string) =>
  db(pid).prepare('SELECT * FROM publishing WHERE project_id=?').all(pid))

ipcMain.handle('publishing:set', (_e, pid: string, format: string, status: string, notes: string) => {
  const d = db(pid)
  const row = d.prepare('SELECT * FROM publishing WHERE project_id=? AND format=?').get(pid, format) as any
  if (row) d.prepare('UPDATE publishing SET status=?, notes=?, updated_at=? WHERE id=?').run(status, notes || '', nowIso(), row.id)
  else d.prepare('INSERT INTO publishing(id,project_id,format,status,notes,updated_at) VALUES(?,?,?,?,?,?)')
    .run(uid(), pid, format, status, notes || '', nowIso())
  return true
})

// ---------- activity ----------

ipcMain.handle('activity:list', (_e, pid: string, limit: number) =>
  db(pid).prepare('SELECT * FROM activity WHERE project_id=? ORDER BY created_at DESC LIMIT ?').all(pid, limit || 15))

// ---------- writing tracker ----------

ipcMain.handle('tracker:get', (_e, pid: string) => getTracker(db(pid), pid))

// ---------- search ----------

ipcMain.handle('search:query', (_e, pid: string, q: string) => {
  const d = db(pid)
  const like = `%${q}%`
  const chapters = d.prepare(`SELECT id,title,order_index FROM chapters WHERE project_id=? AND (title LIKE ? OR content_md LIKE ?) ORDER BY order_index`).all(pid, like, like)
  const research = d.prepare(`SELECT id,title,tags FROM research WHERE project_id=? AND (title LIKE ? OR content LIKE ? OR tags LIKE ?)`).all(pid, like, like, like)
  const glossary = d.prepare(`SELECT id,term FROM glossary WHERE project_id=? AND (term LIKE ? OR definition LIKE ?)`).all(pid, like, like)
  // per-chapter match lines (tags stripped so rich HTML chapters match cleanly)
  const matches: any[] = []
  for (const c of d.prepare('SELECT id,title,content_md FROM chapters WHERE project_id=?').all(pid) as any[]) {
    if (!q) continue
    const plain = (c.content_md || '').replace(/<[^>]+>/g, ' ')
    const lower = plain.toLowerCase()
    const ql = q.toLowerCase()
    let idx = lower.indexOf(ql)
    let n = 0
    while (idx >= 0 && n < 5) {
      matches.push({ chapter_id: c.id, chapter: c.title, snippet: plain.slice(Math.max(0, idx - 40), idx + q.length + 60) })
      idx = lower.indexOf(ql, idx + ql.length)
      n++
    }
  }
  return { chapters, research, glossary, matches }
})

// ---------- backup & restore ----------

ipcMain.handle('backup:create', (_e, pid: string, label: string | null) => {
  const p = createBackup(pid, label)
  logActivity(db(pid), pid, 'Backup created: ' + path.basename(p))
  return p
})

ipcMain.handle('backup:list', () => listBackups())

ipcMain.handle('backup:delete', (_e, backupPath: string) => {
  if (!backupPath.includes('backups')) throw new Error('Refusing to delete outside backups folder')
  fs.unlinkSync(backupPath)
  return true
})

ipcMain.handle('backup:restore', (_e, zipPath: string) => {
  const r = restoreBackup(zipPath)
  return { ...getProject(r.projectId), validation: r.validation }
})

ipcMain.handle('backup:validate', (_e, zipPath: string) => validateBackup(zipPath))

// ---------- exports ----------

ipcMain.handle('export:docx', async (_e, pid: string, chapterId: string | null, saveAs: boolean) => {
  const { project } = getProject(pid)
  const buf = await buildDocx(pid, chapterId)
  let target: string | null = null
  if (saveAs) {
    const r = await dialog.showSaveDialog(win!, {
      defaultPath: (chapterId ? project.title + ' - chapter' : project.title + ' - whole book') + '.docx',
      filters: [{ name: 'Word document', extensions: ['docx'] }],
    })
    if (r.canceled || !r.filePath) return null
    target = r.filePath
  } else {
    const dir = path.join(projectDir(pid), 'exports')
    fs.mkdirSync(dir, { recursive: true })
    target = path.join(dir, (chapterId ? 'chapter-' + chapterId.slice(-6) : slugSafe(project.title) + '-whole-book') + '.docx')
  }
  fs.writeFileSync(target, buf)
  logActivity(db(pid), pid, 'DOCX exported')
  return target
})

ipcMain.handle('export:pdf', async (_e, pid: string, saveAs: boolean, chapterId?: string | null) => {
  const { project } = getProject(pid)
  const buf = await printBookToPdf(pid, chapterId || null)
  let target: string | null = null
  if (saveAs) {
    const r = await dialog.showSaveDialog(win!, {
      defaultPath: project.title + '.pdf',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    if (r.canceled || !r.filePath) return null
    target = r.filePath
  } else {
    const dir = path.join(projectDir(pid), 'exports')
    fs.mkdirSync(dir, { recursive: true })
    target = path.join(dir, slugSafe(project.title) + '.pdf')
  }
  fs.writeFileSync(target, buf)
  logActivity(db(pid), pid, 'PDF exported')
  return target
})

// Render the book through the Chromium print engine so the PDF matches what
// the editor shows: real page sizes, margins, columns, colors, tables.
async function printBookToPdf(pid: string, chapterId: string | null): Promise<Buffer> {
  const { project } = getProject(pid)
  let settings: any = {}
  try { settings = JSON.parse((project as any).page_settings || '{}') } catch { /* defaults */ }
  const sizes: Record<string, [number, number]> = { A4: [8.27, 11.69], Letter: [8.5, 11], Legal: [8.5, 14], A5: [5.83, 8.27] }
  const [wIn, hIn] = settings.pageSize === 'Custom'
    ? [settings.customW || 8.5, settings.customH || 11]
    : (sizes[settings.pageSize] || sizes.A4)
  const landscape = settings.orientation === 'landscape'
  const pw = landscape ? Math.max(wIn, hIn) : Math.min(wIn, hIn)
  const ph = landscape ? Math.min(wIn, hIn) : Math.max(wIn, hIn)
  const m = { top: 1, bottom: 1, left: 1, right: 1, ...(settings.margins || {}) }
  const numPos: string = settings.pageNumber || 'none'
  const hasHeader = (settings.headerText || '').length > 0 || numPos.startsWith('top')
  const hasFooter = (settings.footerText || '').length > 0 || numPos.startsWith('bottom')
  const wantsChrome = hasHeader || hasFooter

  const html = buildPrintHtml(pid, chapterId)
  const tmp = path.join(projectDir(pid), 'exports')
  fs.mkdirSync(tmp, { recursive: true })
  const htmlPath = path.join(tmp, '.print.html')
  fs.writeFileSync(htmlPath, html, 'utf8')

  const printWin = new BrowserWindow({ show: false, webPreferences: { sandbox: true } })
  try {
    await printWin.loadFile(htmlPath)
    const pageSize: any = { width: pw, height: ph }
    const buf = await printWin.webContents.printToPDF({
      pageSize: landscape ? { width: ph, height: pw } : pageSize,
      landscape,
      margins: { top: m.top, bottom: m.bottom, left: m.left, right: m.right },
      printBackground: !!settings.exportBackground && settings.pageColor !== 'white',
      preferCSSPageSize: false,
      displayHeaderFooter: wantsChrome,
      headerTemplate: hasHeader
        ? `<div style="font-size:9px; width:100%; display:flex; justify-content:space-between; padding:0 0.5in; color:#888888;">
             <span>${escapeHtmlMain(settings.headerText || '')}</span>
             ${numPos === 'top-right' ? '<span></span>' : ''}
             ${numPos === 'top-center' ? '<span class="pageNumber"></span>' : ''}
             ${numPos === 'top-right' ? '<span class="pageNumber"></span>' : ''}
           </div>`
        : '<span></span>',
      footerTemplate: hasFooter
        ? `<div style="font-size:9px; width:100%; display:flex; justify-content:space-between; padding:0 0.5in; color:#888888;">
             <span>${escapeHtmlMain(settings.footerText || '')}</span>
             ${numPos === 'bottom-center' ? '<span style="flex:1; text-align:center" class="pageNumber"></span>' : ''}
             ${numPos === 'bottom-right' ? '<span style="margin-left:auto" class="pageNumber"></span>' : ''}
           </div>`
        : '<span></span>',
    })
    return buf
  } finally {
    printWin.destroy()
    try { fs.unlinkSync(htmlPath) } catch { /* ignore */ }
  }
}

function escapeHtmlMain(s: string): string {
  return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

ipcMain.handle('export:markdown', (_e, pid: string, saveAs: boolean) => {
  const { project, chapters } = getProject(pid)
  const md = bookToMarkdown(project, chapters)
  let target: string | null = null
  if (saveAs) {
    target = null // resolved below via sync dialog is not possible; use exports dir
  }
  const dir = path.join(projectDir(pid), 'exports')
  fs.mkdirSync(dir, { recursive: true })
  target = path.join(dir, slugSafe(project.title) + '.md')
  fs.writeFileSync(target, md, 'utf8')
  logActivity(db(pid), pid, 'Markdown exported')
  return target
})

// ---------- EPUB / HTML / TXT exports ----------

function exportsDir(pid: string): string {
  const dir = path.join(projectDir(pid), 'exports')
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

ipcMain.handle('export:epub', (_e, pid: string) => {
  const { project } = getProject(pid)
  const { buffer, report } = buildEpub(pid)
  const target = path.join(exportsDir(pid), slugSafe(project.title) + '.epub')
  fs.writeFileSync(target, buffer)
  logActivity(db(pid), pid, 'EPUB exported')
  return { target, report }
})

ipcMain.handle('export:html', (_e, pid: string) => {
  const { project } = getProject(pid)
  const html = buildPrintHtml(pid, null)
  const target = path.join(exportsDir(pid), slugSafe(project.title) + '.html')
  fs.writeFileSync(target, html, 'utf8')
  logActivity(db(pid), pid, 'HTML exported')
  return target
})

ipcMain.handle('export:txt', (_e, pid: string) => {
  const { project } = getProject(pid)
  const txt = buildTxt(pid)
  const target = path.join(exportsDir(pid), slugSafe(project.title) + '.txt')
  fs.writeFileSync(target, txt, 'utf8')
  logActivity(db(pid), pid, 'TXT exported')
  return target
})

// ---------- QA + duplicate detection ----------

ipcMain.handle('qa:report', (_e, pid: string) => buildQaReport(pid))
ipcMain.handle('health:check', (_e, pid: string) => buildHealthReport(pid))
ipcMain.handle('duplicates:find', (_e, pid: string) => findDuplicates(pid))
ipcMain.handle('numbers:preview', (_e, pid: string) => {
  const { project, chapters } = getProject(pid)
  return chapterDisplayNumbers(project, chapters)
})

ipcMain.handle('export:json', (_e, pid: string) => {
  const { project } = getProject(pid)
  const dir = path.join(projectDir(pid), 'exports')
  fs.mkdirSync(dir, { recursive: true })
  const target = path.join(dir, slugSafe(project.title) + '-full-dump.json')
  fs.writeFileSync(target, buildJsonDump(pid), 'utf8')
  logActivity(db(pid), pid, 'Project JSON exported')
  return target
})

ipcMain.handle('export:projectZip', (_e, pid: string) => exportProjectZip(pid))

ipcMain.handle('exports:list', (_e, pid: string) => {
  const dir = path.join(projectDir(pid), 'exports')
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).map(f => {
    const st = fs.statSync(path.join(dir, f))
    return { file: f, path: path.join(dir, f), size: st.size, created: st.mtime.toISOString() }
  }).sort((a, b) => b.created.localeCompare(a.created))
})

ipcMain.handle('shell:showInFolder', (_e, p: string) => { shell.showItemInFolder(p); return true })
ipcMain.handle('shell:openPath', (_e, p: string) => shell.openPath(p))

// ---------- clipboard ----------

ipcMain.handle('clipboard:readText', () => clipboard.readText())

// ---------- offline dictionary / thesaurus ----------

ipcMain.handle('dict:lookup', (_e, word: string) => lookupWord(word))
ipcMain.handle('syn:lookup', (_e, word: string) => lookupSynonyms(word))
ipcMain.handle('clipboard:readHTML', () => clipboard.readHTML())
ipcMain.handle('clipboard:writeText', (_e, t: string) => { clipboard.writeText(t || ''); return true })

// ---------- migration from Phase 0 localStorage ----------

ipcMain.handle('migrate:import', (_e, payload: any) => {
  ensureDirs()
  const created: string[] = []
  for (const p of payload.projects || []) {
    const proj = createProject(p.title || 'Imported project', p.author || '', p.subtitle || '', p.word_goal || 50000, p.current_stage || 'drafting', p.created_at)
    const d = db(proj.project.id)
    const chapters = (payload.chapters || []).filter((c: any) => c.project_id === p.id)
    chapters.forEach((c: any, i: number) => {
      d.prepare(`INSERT INTO chapters(id,project_id,title,order_index,content_md,word_count,status,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?)`).run(uid(), proj.project.id, c.title || `Chapter ${i + 1}`, i, c.content_md || '',
        countWords(c.content_md || ''), c.status || 'draft', c.created_at || nowIso(), c.updated_at || nowIso())
    })
    for (const v of (payload.versions || []).filter((v: any) => chapters.some((c: any) => c.id === v.chapter_id))) {
      const idx = chapters.findIndex((c: any) => c.id === v.chapter_id)
      if (idx >= 0) {
        const newId = (d.prepare('SELECT id FROM chapters WHERE project_id=? ORDER BY order_index LIMIT 1 OFFSET ?').get(proj.project.id, idx) as any)?.id
        if (newId) d.prepare('INSERT INTO versions(id,chapter_id,content_md,created_at,label) VALUES(?,?,?,?,?)')
          .run(uid(), newId, v.content_md || '', v.created_at || nowIso(), v.label || 'imported')
      }
    }
    created.push(proj.project.id)
  }
  return created
})

// Import a JSON dump into an EXISTING project (chapters appended, project_id set on every row)
ipcMain.handle('import:intoProject', (_e, pid: string, payload: any) => {
  const d = db(pid)
  const chapters: any[] = payload.chapters || []
  const start = (d.prepare('SELECT COALESCE(MAX(order_index),-1) m FROM chapters WHERE project_id=?').get(pid) as any).m + 1
  const newIds: string[] = []
  d.transaction(() => {
    chapters.forEach((c: any, i: number) => {
      const id = uid()
      newIds.push(id)
      d.prepare(`INSERT INTO chapters(id,project_id,title,order_index,content_md,word_count,status,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?)`).run(id, pid, c.title || `Imported chapter ${i + 1}`, start + i, c.content_md || '',
        countWords(c.content_md || ''), c.status || 'draft', c.created_at || nowIso(), c.updated_at || nowIso())
    })
    for (const n of payload.research || []) {
      d.prepare('INSERT INTO research(id,project_id,title,content,source,tags,linked_chapter,created_at) VALUES(?,?,?,?,?,?,?,?)')
        .run(uid(), pid, n.title || '', n.content || '', n.source || '', n.tags || '', n.linked_chapter || null, n.created_at || nowIso())
    }
    for (const g of payload.glossary || []) {
      d.prepare('INSERT INTO glossary(id,project_id,term,definition) VALUES(?,?,?,?)')
        .run(uid(), pid, g.term || '', g.definition || '')
    }
  })()
  logActivity(d, pid, `Imported ${chapters.length} chapter(s) from JSON into this project`)
  recordWordHistory(d, pid, 0)
  return getProject(pid)
})

// ---------- local AI (Ollama on localhost only, opt-in) ----------

ipcMain.handle('ai:check', async () => {
  try {
    const res = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(1500) })
    if (!res.ok) return { connected: false, models: [] }
    const j = await res.json()
    return { connected: true, models: (j.models || []).map((m: any) => m.name) }
  } catch {
    return { connected: false, models: [] }
  }
})

ipcMain.handle('ai:suggest', async (_e, text: string, model: string) => {
  try {
    const res = await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: model || 'llama3.2:3b',
        prompt: `You are a writing assistant. Analyze the following passage and give up to 3 short, concrete improvement suggestions. Reply as a plain list, one suggestion per line, no preamble.\n\nPassage:\n${text.slice(0, 4000)}`,
        stream: false,
      }),
      signal: AbortSignal.timeout(60000),
    })
    if (!res.ok) return { ok: false, suggestions: [], message: 'Local AI not connected' }
    const j = await res.json()
    const lines = String(j.response || '').split('\n').map((l: string) => l.replace(/^[-*\d.\s]+/, '').trim()).filter((l: string) => l.length > 8).slice(0, 3)
    return { ok: true, suggestions: lines, message: '' }
  } catch {
    return { ok: false, suggestions: [], message: 'Local AI not connected' }
  }
})

function slugSafe(s: string): string {
  return (s || 'manuscript').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'manuscript'
}
