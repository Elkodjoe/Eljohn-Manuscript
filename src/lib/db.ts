// Typed IPC client. All data lives in SQLite in the Electron main process.
// The renderer never touches files or the DB directly.

const ipc = () => {
  if (!window.eljohn) throw new Error('Eljohn Manuscript must run inside Electron')
  return window.eljohn.invoke.bind(window.eljohn)
}

export const api = {
  // projects
  listProjects: () => ipc()('projects:list'),
  createProject: (title: string, author: string, subtitle: string) => ipc()('projects:create', title, author, subtitle),
  openProject: (pid: string) => ipc()('projects:open', pid),
  updateProject: (pid: string, patch: Record<string, unknown>) => ipc()('projects:update', pid, patch),
  deleteProject: (pid: string) => ipc()('projects:delete', pid),
  rootPath: () => ipc()('projects:rootPath'),
  // chapters
  createChapter: (pid: string, title: string, kind?: string, volumeId?: string, content?: string) => ipc()('chapters:create', pid, title, kind, volumeId, content),
  updateChapter: (pid: string, chapterId: string, patch: Record<string, unknown>) => ipc()('chapters:update', pid, chapterId, patch),
  deleteChapter: (pid: string, chapterId: string) => ipc()('chapters:delete', pid, chapterId),
  reorderChapters: (pid: string, ids: string[]) => ipc()('chapters:reorder', pid, ids),
  // restore a single chapter from a JSON dump or backup ZIP (empty-chapter recovery)
  restoreChapterFromData: (pid: string, chapterId: string, fileName: string, dataB64: string, pickIndex?: number) =>
    ipc()('chapters:restoreFromData', pid, chapterId, fileName, dataB64, pickIndex),
  // sections (volumes / parts)
  listSections: (pid: string) => ipc()('sections:list', pid),
  createSection: (pid: string, title: string, kind: string) => ipc()('sections:create', pid, title, kind),
  updateSection: (pid: string, sectionId: string, patch: Record<string, unknown>) => ipc()('sections:update', pid, sectionId, patch),
  deleteSection: (pid: string, sectionId: string) => ipc()('sections:delete', pid, sectionId),
  reorderSections: (pid: string, ids: string[]) => ipc()('sections:reorder', pid, ids),
  // versions
  createVersion: (pid: string, chapterId: string, label: string) => ipc()('versions:create', pid, chapterId, label),
  listVersions: (pid: string, chapterId: string) => ipc()('versions:list', pid, chapterId),
  restoreVersion: (pid: string, versionId: string) => ipc()('versions:restore', pid, versionId),
  // research
  listResearch: (pid: string) => ipc()('research:list', pid),
  addResearch: (pid: string, r: { title: string; content: string; source: string; tags: string[]; linked_chapter?: string }) => ipc()('research:add', pid, r),
  updateResearch: (pid: string, id: string, patch: Record<string, unknown>) => ipc()('research:update', pid, id, patch),
  deleteResearch: (pid: string, id: string) => ipc()('research:delete', pid, id),
  // glossary
  listGlossary: (pid: string) => ipc()('glossary:list', pid),
  addGlossary: (pid: string, term: string, definition: string) => ipc()('glossary:add', pid, term, definition),
  deleteGlossary: (pid: string, id: string) => ipc()('glossary:delete', pid, id),
  // comments
  listComments: (pid: string) => ipc()('comments:list', pid),
  addComment: (pid: string, chapterId: string, text: string, anchorText: string) => ipc()('comments:add', pid, chapterId, text, anchorText),
  resolveComment: (pid: string, id: string, resolved: boolean) => ipc()('comments:resolve', pid, id, resolved),
  deleteComment: (pid: string, id: string) => ipc()('comments:delete', pid, id),
  // tracked changes
  listTracked: (pid: string) => ipc()('tracked:list', pid),
  addTracked: (pid: string, chapterId: string, oldText: string, newText: string) => ipc()('tracked:add', pid, chapterId, oldText, newText),
  setTrackedStatus: (pid: string, id: string, status: string, apply: boolean) => ipc()('tracked:setStatus', pid, id, status, apply),
  deleteTracked: (pid: string, id: string) => ipc()('tracked:delete', pid, id),
  // publishing
  listPublishing: (pid: string) => ipc()('publishing:list', pid),
  setPublishing: (pid: string, format: string, status: string, notes: string) => ipc()('publishing:set', pid, format, status, notes),
  // activity
  listActivity: (pid: string, limit?: number) => ipc()('activity:list', pid, limit || 15),
  // writing tracker
  trackerGet: (pid: string) => ipc()('tracker:get', pid),
  // search
  search: (pid: string, q: string) => ipc()('search:query', pid, q),
  // backup
  createBackup: (pid: string, label: string | null) => ipc()('backup:create', pid, label),
  listBackups: () => ipc()('backup:list'),
  deleteBackup: (p: string) => ipc()('backup:delete', p),
  restoreBackup: (p: string) => ipc()('backup:restore', p),
  // exports
  exportDocx: (pid: string, chapterId: string | null, saveAs: boolean) => ipc()('export:docx', pid, chapterId, saveAs),
  exportPdf: (pid: string, saveAs: boolean) => ipc()('export:pdf', pid, saveAs),
  exportMarkdown: (pid: string) => ipc()('export:markdown', pid),
  exportJson: (pid: string) => ipc()('export:json', pid),
  exportEpub: (pid: string) => ipc()('export:epub', pid),
  exportHtml: (pid: string) => ipc()('export:html', pid),
  exportTxt: (pid: string) => ipc()('export:txt', pid),
  exportProjectZip: (pid: string) => ipc()('export:projectZip', pid) as Promise<{ path: string; count: number; words: number }>,
  // QA / preservation
  qaReport: (pid: string) => ipc()('qa:report', pid),
  findDuplicates: (pid: string) => ipc()('duplicates:find', pid),
  healthCheck: (pid: string) => ipc()('health:check', pid),
  validateBackup: (zipPath: string) => ipc()('backup:validate', zipPath),
  listExports: (pid: string) => ipc()('exports:list', pid),
  showInFolder: (p: string) => ipc()('shell:showInFolder', p),
  openPath: (p: string) => ipc()('shell:openPath', p),
  readClipboard: () => ipc()('clipboard:readText'),
  readClipboardHtml: () => ipc()('clipboard:readHTML'),
  writeClipboard: (t: string) => ipc()('clipboard:writeText', t),
  // migration
  migrateImport: (payload: unknown) => ipc()('migrate:import', payload),
  // import JSON into an existing project
  importIntoProject: (pid: string, payload: unknown) => ipc()('import:intoProject', pid, payload),
  // one-click import (opens a native picker in the main process)
  importMarkdownFolder: (pid: string | null) => ipc()('import:markdownFolder', pid),
  importEljohnFile: (pid: string | null) => ipc()('import:eljohnFile', pid),
  // offline dictionary / thesaurus (bundled WordSet data)
  dictLookup: (word: string) => ipc()('dict:lookup', word),
  synLookup: (word: string) => ipc()('syn:lookup', word),
  // AI (Ollama, localhost only, opt-in)
  aiCheck: () => ipc()('ai:check'),
  aiSuggest: (text: string, model: string) => ipc()('ai:suggest', text, model),
}

export function countWords(t: string): number {
  const m = (t || '').trim().match(/\S+/g)
  return m ? m.length : 0
}
