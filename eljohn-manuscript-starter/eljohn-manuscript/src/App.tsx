import { useEffect, useMemo, useState } from 'react'
import { loadState, saveState, countWords } from './lib/db'
import type { Project, Chapter } from './types'
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36)
export default function App() {
  const [state, setState] = useState<any>(() => loadState())
  const [projectId, setProjectId] = useState<string | null>(null)
  const [chapterId, setChapterId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('Saved')
  useEffect(() => { saveState(state) }, [state])
  const projects: Project[] = state.projects || []
  const chapters: Chapter[] = useMemo(() => (state.chapters || []).filter((c: Chapter) => c.project_id === projectId).sort((a: Chapter, b: Chapter) => a.order_index - b.order_index), [state, projectId])
  const currentProject = projects.find(p => p.id === projectId)
  const currentChapter = chapters.find(c => c.id === chapterId)
  const filtered = search ? chapters.filter(c => (c.title + c.content_md).toLowerCase().includes(search.toLowerCase())) : chapters
  const totalWords = chapters.reduce((s, c) => s + (c.word_count || 0), 0)
  function createProject() {
    const title = prompt('Project title?', 'TWO DIRECTIONS IN A PERSON') || 'Untitled'
    const p: Project = { id: uid(), title, author: 'Emmanuel Kodjoe', subtitle: '', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), current_stage: 'drafting', word_goal: 50000 }
    setState((s: any) => ({ ...s, projects: [...(s.projects || []), p] })); setProjectId(p.id)
  }
  function addChapter() {
    if (!projectId) return
    const c: Chapter = { id: uid(), project_id: projectId, title: `Chapter ${chapters.length + 1}`, order_index: chapters.length, content_md: '', word_count: 0, status: 'draft', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
    setState((s: any) => ({ ...s, chapters: [...(s.chapters || []), c] })); setChapterId(c.id)
  }
  function updateChapter(text: string) {
    if (!chapterId) return
    setStatus('Saving...')
    setState((s: any) => ({ ...s, chapters: (s.chapters || []).map((c: Chapter) => c.id === chapterId ? { ...c, content_md: text, word_count: countWords(text), updated_at: new Date().toISOString() } : c) }))
    setTimeout(() => setStatus('Saved • ' + new Date().toLocaleTimeString()), 300)
  }
  function exportProject() {
    const data = JSON.stringify(state, null, 2)
    const blob = new Blob([data], { type: 'application/json' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (currentProject?.title || 'eljohn-manuscript') + '.json'; a.click()
  }
  return (
    <div className="layout">
      <aside className="sidebar">
        <h1>Eljohn<br />Manuscript</h1><p className="tag">Local-only • Offline-first</p>
        <button onClick={createProject}>+ New Project</button>
        <input placeholder="Search chapters..." value={search} onChange={e => setSearch(e.target.value)} />
        <h3>Projects</h3>
        {projects.map(p => <div key={p.id} className={p.id === projectId ? 'item active' : 'item'} onClick={() => { setProjectId(p.id); setChapterId(null) }}>{p.title}</div>)}
        {currentProject && <><h3>Chapters — {totalWords.toLocaleString()} words</h3><button onClick={addChapter}>+ Add Chapter</button>
        {filtered.map(c => <div key={c.id} className={c.id === chapterId ? 'item active' : 'item'} onClick={() => setChapterId(c.id)}>{c.title} <span>{c.word_count}w</span></div>)}
        <button onClick={exportProject}>Export Project JSON</button></>}
      </aside>
      <main className="main">
        {!currentProject && <div className="empty"><h2>Welcome to Eljohn Manuscript</h2><p>Create a project to begin. Everything stays on this machine.</p><button onClick={createProject}>Create Your First Project</button></div>}
        {currentProject && !currentChapter && <div className="empty"><h2>{currentProject.title}</h2><p>{chapters.length} chapters • {totalWords.toLocaleString()} words • Goal {currentProject.word_goal.toLocaleString()}</p><button onClick={addChapter}>Add Chapter</button></div>}
        {currentChapter && <><div className="topbar"><input value={currentChapter.title} onChange={e => setState((s: any) => ({ ...s, chapters: (s.chapters || []).map((c: Chapter) => c.id === chapterId ? { ...c, title: e.target.value } : c) }))} /><span>{status} • {currentChapter.word_count} words</span></div>
        <textarea value={currentChapter.content_md} onChange={e => updateChapter(e.target.value)} placeholder="Write here... Markdown supported. Autosaves as you type." /></>}
      </main>
    </div>
  )
}
