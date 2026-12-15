import { useCallback, useEffect, useState } from 'react'
import type { Project, Chapter, ResearchNote, GlossaryTerm, Comment, TrackedChange, Activity, BackupInfo, ExportInfo, SearchResult } from './types'
import { api } from './lib/db'
import Sidebar from './components/Sidebar'
import Dashboard from './components/Dashboard'
import Editor from './components/Editor'
import ResearchPanel from './components/ResearchPanel'
import GlossaryPanel from './components/GlossaryPanel'
import CommentsPanel from './components/CommentsPanel'
import PublishingPanel from './components/PublishingPanel'
import TrackerPanel from './components/TrackerPanel'
import QaPanel from './components/QaPanel'
import Modal, { type ModalField } from './components/Modal'
import { ContextMenu, type MenuItem } from './components/ContextMenu'
import { isEnabled, setEnabled, checkConnection, getModel, setModel } from './lib/localAi'

type Tab = 'dashboard' | 'tracker' | 'search' | 'research' | 'glossary' | 'editing' | 'quality' | 'publishing' | 'settings'

const TABS: { key: Tab; label: string }[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'tracker', label: 'Tracker' },
  { key: 'search', label: 'Search' },
  { key: 'research', label: 'Research' },
  { key: 'glossary', label: 'Glossary' },
  { key: 'editing', label: 'Review' },
  { key: 'quality', label: 'Quality' },
  { key: 'publishing', label: 'Publish' },
  { key: 'settings', label: 'Settings' },
]

const LEGACY_KEY = 'eljohn-manuscript-v1'
const SAVED_SEARCHES_KEY = 'eljohn-saved-searches'

function loadLegacy(): any | null {
  try {
    const s = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null')
    if (s && Array.isArray(s.projects) && s.projects.length > 0) return s
  } catch { /* none */ }
  return null
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>([])
  const [projectId, setProjectId] = useState<string | null>(null)
  const [project, setProject] = useState<Project | null>(null)
  const [chapters, setChapters] = useState<Chapter[]>([])
  const [chapterId, setChapterId] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('dashboard')
  const [focusMode, setFocusMode] = useState(false)
  const [chapterFilter, setChapterFilter] = useState('')

  const [notes, setNotes] = useState<ResearchNote[]>([])
  const [terms, setTerms] = useState<GlossaryTerm[]>([])
  const [comments, setComments] = useState<Comment[]>([])
  const [tracked, setTracked] = useState<TrackedChange[]>([])
  const [activity, setActivity] = useState<Activity[]>([])
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [exports, setExports] = useState<ExportInfo[]>([])

  const [globalQuery, setGlobalQuery] = useState('')
  const [results, setResults] = useState<SearchResult | null>(null)
  const [savedSearches, setSavedSearches] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(SAVED_SEARCHES_KEY) || '[]') } catch { return [] }
  })

  const [legacy, setLegacy] = useState<any | null>(() => loadLegacy())
  const [session, setSession] = useState<{ baseline: number; start: number }>({ baseline: 0, start: Date.now() })
  const [modal, setModal] = useState<{ title: string; fields: ModalField[]; onOk: (v: Record<string, string>) => void } | null>(null)
  const [migrating, setMigrating] = useState(false)
  const [aiOn, setAiOn] = useState(() => isEnabled())
  const [aiModels, setAiModels] = useState<string[]>([])
  const [aiModel, setAiModel] = useState(() => getModel())
  const [rootPath, setRootPath] = useState('')

  useEffect(() => {
    api.listProjects().then(setProjects).catch(e => console.error(e))
    api.rootPath().then(setRootPath).catch(() => {})
  }, [])

  const refreshProject = useCallback(async () => {
    if (!projectId) return
    const book = await api.openProject(projectId)
    setProject(book.project)
    setChapters(book.chapters)
    setProjectId(book.project.id)
  }, [projectId])

  const refreshLists = useCallback(async () => {
    if (!projectId) return
    const [n, g, c, t, a, b, x] = await Promise.all([
      api.listResearch(projectId), api.listGlossary(projectId), api.listComments(projectId),
      api.listTracked(projectId), api.listActivity(projectId, 15), api.listBackups(), api.listExports(projectId),
    ])
    setNotes(n); setTerms(g); setComments(c); setTracked(t); setActivity(a); setBackups(b); setExports(x)
  }, [projectId])

  const refreshAll = useCallback(async () => {
    await refreshProject()
    await refreshLists()
  }, [refreshProject, refreshLists])

  async function selectProject(id: string) {
    setProjectId(id)
    setChapterId(null)
    setProject(null)
    setChapters([])
    const book = await api.openProject(id)
    setProject(book.project)
    setChapters(book.chapters)
    setSession({ baseline: book.chapters.reduce((s: number, c: Chapter) => s + (c.word_count || 0), 0), start: Date.now() })
    await refreshLists()
  }

  async function refreshProjects() {
    setProjects(await api.listProjects())
  }

  function newProject() {
    setModal({
      title: 'New Project',
      fields: [
        { key: 'title', label: 'Project title', value: 'Untitled Book' },
        { key: 'author', label: 'Author name', value: 'Emmanuel Kodjoe' },
      ],
      onOk: async v => {
        setModal(null)
        if (!v.title.trim()) return
        const p = await api.createProject(v.title.trim(), v.author.trim() || 'Emmanuel Kodjoe', '')
        await refreshProjects()
        await selectProject((p as any).project.id)
      },
    })
  }

  async function deleteProject(id: string) {
    await api.deleteProject(id)
    if (projectId === id) { setProjectId(null); setProject(null); setChapters([]); setChapterId(null) }
    refreshProjects()
  }

  const chapterCallbacks = {
    onSelect: (id: string) => { setChapterId(id); setTab('dashboard') },
    onAdd: async () => {
      if (!projectId) return
      const c = await api.createChapter(projectId, '')
      setChapters(await (async () => (await api.openProject(projectId)).chapters)())
      setChapterId((c as any).id)
    },
    onRename: async (id: string, current: string) => {
      setModal({
        title: 'Rename chapter',
        fields: [{ key: 'title', label: 'Chapter title', value: current }],
        onOk: async v => {
          setModal(null)
          if (v.title.trim()) await api.updateChapter(projectId!, id, { title: v.title.trim() })
          refreshProject()
        },
      })
    },
    onDelete: async (id: string) => {
      await api.deleteChapter(projectId!, id)
      if (chapterId === id) setChapterId(null)
      refreshProject()
    },
    onMove: async (id: string, dir: number) => {
      const ids = chapters.map(c => c.id)
      const i = ids.indexOf(id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= ids.length) return
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
      setChapters(await api.reorderChapters(projectId!, ids))
    },
  }

  // ---- one-click import from the welcome screen (no project open yet) ----
  const [importMenu, setImportMenu] = useState<{ x: number; y: number } | null>(null)
  const [importBusy, setImportBusy] = useState(false)
  async function runWelcomeImport(kind: 'md' | 'file') {
    setImportBusy(true)
    try {
      const r = kind === 'md'
        ? await api.importMarkdownFolder(null)
        : await api.importEljohnFile(null)
      if (r) {
        await refreshProjects()
        await selectProject(r.projectId)
        alert(`Imported ${r.count} chapters, ${Number(r.words).toLocaleString()} words.`)
      }
    } catch (err: any) {
      alert(err?.message || String(err))
    } finally {
      setImportBusy(false)
    }
  }
  const welcomeImportItems: MenuItem[] = [
    { header: true, label: 'Import Book' },
    { label: 'Folder of Markdown (.md files)', onClick: () => runWelcomeImport('md') },
    { label: 'Eljohn ZIP / JSON project', onClick: () => runWelcomeImport('file') },
  ]

  // ---- global search ----
  async function doSearch(q: string) {
    setGlobalQuery(q)
    if (!projectId || !q.trim()) { setResults(null); return }
    setResults(await api.search(projectId, q))
  }
  function saveSearch() {
    if (!globalQuery.trim()) return
    const next = Array.from(new Set([globalQuery.trim(), ...savedSearches])).slice(0, 10)
    setSavedSearches(next)
    localStorage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(next))
  }

  // ---- settings ----
  async function toggleAi(on: boolean) {
    setEnabled(on)
    setAiOn(on)
    if (on) {
      const conn = await checkConnection()
      setAiModels(conn.models)
      if (conn.models.length && !getModel()) { setModel(conn.models[0]); setAiModel(conn.models[0]) }
    }
  }

  // ---- migration ----
  async function doMigrate() {
    if (!legacy) return
    setMigrating(true)
    try {
      const ids: string[] = await api.migrateImport(legacy)
      localStorage.removeItem(LEGACY_KEY)
      setLegacy(null)
      await refreshProjects()
      if (ids.length > 0) await selectProject(ids[0])
    } finally {
      setMigrating(false)
    }
  }

  const chapter = chapters.find(c => c.id === chapterId) || null
  const totalWords = chapters.reduce((s, c) => s + (c.word_count || 0), 0)

  return (
    <div className="layout">
      {modal && (
        <Modal
          title={modal.title}
          fields={modal.fields}
          okLabel="Create"
          onCancel={() => setModal(null)}
          onOk={v => modal.onOk(v)}
        />
      )}
      <Sidebar
        projects={projects}
        projectId={projectId}
        chapters={chapters}
        chapterId={chapterId}
        search={chapterFilter}
        focusMode={focusMode}
        totalWords={totalWords}
        onSearch={setChapterFilter}
        onSelectProject={selectProject}
        onNewProject={newProject}
        onDeleteProject={deleteProject}
        chapterCallbacks={chapterCallbacks}
        onToggleFocus={() => setFocusMode(!focusMode)}
        onOpenSettings={() => setTab('settings')}
        onChanged={refreshAll}
      />

      <main className="main">
        {legacy && (
          <div className="banner">
            Phase 0 local data found ({legacy.projects.length} project(s)).
            <button className="mini" disabled={migrating} onClick={doMigrate}>{migrating ? 'Importing...' : 'Import into SQLite'}</button>
            <button className="mini" onClick={() => { localStorage.removeItem(LEGACY_KEY); setLegacy(null) }}>Discard</button>
          </div>
        )}

        {!project && (
          <div className="empty">
            <h2>Welcome to Eljohn Manuscript</h2>
            <p>Create a project. Everything stays on this machine in SQLite under:</p>
            <code>{rootPath || '~/EljohnManuscript'}</code>
            <p className="muted">No cloud. No accounts. No external AI. Your words, your files, your exports.</p>
            <button className="import-btn" disabled={importBusy} onClick={e => setImportMenu({ x: e.clientX, y: e.clientY })}>
              {importBusy ? 'Importing…' : 'Import Book'}
            </button>
            <p className="muted">…or start empty:</p>
            <button onClick={newProject}>Create Your First Project</button>
          </div>
        )}

        {project && (
          <div className="workspace">
            <div className="center-col">
              {chapter ? (
                <Editor
                  key={project.id}
                  project={project}
                  chapter={chapter}
                  projectWords={totalWords}
                  glossary={terms}
                  onChanged={refreshAll}
                  focusMode={focusMode}
                  onToggleFocus={() => setFocusMode(!focusMode)}
                />
              ) : (
                <Dashboard project={project} chapters={chapters} activity={activity} onChanged={refreshAll}
                  onJumpToChapter={id => { setChapterId(id); setTab('dashboard') }} />
              )}
            </div>

            <div className="dock">
              <div className="tabs">
                {TABS.map(t => (
                  <button key={t.key} className={t.key === tab ? 'tab active' : 'tab'} onClick={() => setTab(t.key)}>{t.label}</button>
                ))}
              </div>
              <div className="dock-body">
                {tab === 'dashboard' && <Dashboard project={project} chapters={chapters} activity={activity} onChanged={refreshAll}
                  onJumpToChapter={id => { setChapterId(id); setTab('dashboard') }} />}
                {tab === 'tracker' && (
                  <TrackerPanel
                    project={project}
                    chapters={chapters}
                    sessionWords={totalWords - session.baseline}
                    sessionStart={session.start}
                    onChanged={refreshAll}
                  />
                )}
                {tab === 'search' && (
                  <div className="panel">
                    <h2>Search</h2>
                    <div className="row">
                      <input
                        className="search"
                        placeholder="Search chapters, research, glossary..."
                        value={globalQuery}
                        onChange={e => doSearch(e.target.value)}
                      />
                      <button className="mini" onClick={saveSearch}>Save search</button>
                    </div>
                    {savedSearches.length > 0 && (
                      <div className="tags">
                        {savedSearches.map(s => <span key={s} className="tagchip clickable" onClick={() => doSearch(s)}>{s}</span>)}
                      </div>
                    )}
                    {results && (
                      <>
                        <h3>Chapters ({results.chapters.length})</h3>
                        {results.chapters.map(c => (
                          <div key={c.id} className="file-row">
                            <span className="clickable" onClick={() => { setChapterId(c.id); setTab('dashboard') }}>{c.title}</span>
                          </div>
                        ))}
                        <h3>Matches ({results.matches.length})</h3>
                        {results.matches.map((m, i) => (
                          <div key={i} className="file-row">
                            <span className="clickable" onClick={() => { setChapterId(m.chapter_id); setTab('dashboard') }}>
                              <b>{m.chapter}</b>: ...{m.snippet}...
                            </span>
                          </div>
                        ))}
                        <h3>Research ({results.research.length})</h3>
                        {results.research.map(r => <div key={r.id} className="file-row"><span>{r.title}</span><small>{r.tags}</small></div>)}
                        <h3>Glossary ({results.glossary.length})</h3>
                        {results.glossary.map(g => <div key={g.id} className="file-row"><span>{g.term}</span></div>)}
                      </>
                    )}
                  </div>
                )}
                {tab === 'research' && (
                  <ResearchPanel projectId={project.id} chapters={chapters} notes={notes} onChanged={refreshLists}
                    onJumpToChapter={id => { setChapterId(id); setTab('dashboard') }} />
                )}
                {tab === 'glossary' && <GlossaryPanel projectId={project.id} terms={terms} onChanged={refreshLists} />}
                {tab === 'editing' && (
                  <CommentsPanel projectId={project.id} chapters={chapters} comments={comments} tracked={tracked}
                    onChanged={refreshAll} onJumpToChapter={id => { setChapterId(id); setTab('dashboard') }} />
                )}
                {tab === 'quality' && (
                  <QaPanel projectId={project.id} onChanged={refreshAll}
                    onJumpToChapter={id => { setChapterId(id); setTab('dashboard') }} />
                )}
                {tab === 'publishing' && (
                  <PublishingPanel project={project} chapters={chapters} backups={backups} exports={exports}
                    onChanged={refreshAll} onRefreshArtifacts={refreshLists} />
                )}
                {tab === 'settings' && (
                  <div className="panel">
                    <h2>Settings</h2>
                    <h3>Local AI (off by default)</h3>
                    <label className="check-row">
                      <input type="checkbox" checked={aiOn} onChange={e => toggleAi(e.target.checked)} />
                      Enable local AI suggestions (Ollama on this machine only)
                    </label>
                    <p className="muted">
                      When enabled, the app talks only to <code>127.0.0.1:11434</code> (Ollama). Suggestions are shown with
                      Accept/Dismiss — nothing is ever applied automatically. If no model is running you see
                      "Local AI not connected" and nothing else happens.
                    </p>
                    {aiOn && (
                      <label>Model
                        <input value={aiModel} onChange={e => setModel(e.target.value)} placeholder="llama3.2:3b" list="ai-models" />
                      </label>
                    )}
                    <datalist id="ai-models">{aiModels.map(m => <option key={m} value={m} />)}</datalist>
                    <h3>Storage</h3>
                    <p className="muted">Data root: <code>{rootPath}</code></p>
                    <p className="muted">One project = one folder + one SQLite database. Backups live in <code>backups/</code>.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {importMenu && (
        <ContextMenu x={importMenu.x} y={importMenu.y} items={welcomeImportItems} onClose={() => setImportMenu(null)} />
      )}
    </div>
  )
}
