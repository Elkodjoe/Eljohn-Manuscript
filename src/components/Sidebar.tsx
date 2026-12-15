import { useState } from 'react'
import type { Project, Chapter } from '../types'
import { api } from '../lib/db'
import ChapterList from './ChapterList'
import { ContextMenu, type MenuItem } from './ContextMenu'

type Props = {
  projects: Project[]
  projectId: string | null
  chapters: Chapter[]
  chapterId: string | null
  search: string
  focusMode: boolean
  onSearch: (q: string) => void
  onSelectProject: (id: string) => void
  onNewProject: () => void
  onDeleteProject: (id: string) => void
  chapterCallbacks: {
    onSelect: (id: string) => void
    onAdd: () => void
    onRename: (id: string, title: string) => void
    onDelete: (id: string) => void
    onMove: (id: string, dir: number) => void
  }
  onToggleFocus: () => void
  onOpenSettings: () => void
  totalWords: number
  onChanged: () => void
}

export default function Sidebar(p: Props) {
  const [projMenu, setProjMenu] = useState<{ x: number; y: number; project: Project } | null>(null)

  async function exportZip(pr: Project) {
    try {
      const r = await api.exportProjectZip(pr.id)
      alert(`Exported ${r.count} chapters, ${r.words.toLocaleString()} words to ${r.path}`)
    } catch (err: any) {
      alert('Export failed: ' + (err?.message || err))
    }
  }

  function projectMenuItems(pr: Project): MenuItem[] {
    return [
      { header: true, label: pr.title },
      { label: 'Export Project ZIP', onClick: () => exportZip(pr) },
      { separator: true },
      { label: 'Delete Project', onClick: () => { if (confirm('Delete project "' + pr.title + '" and ALL its chapters? The folder moves to the Recycle Bin.')) p.onDeleteProject(pr.id) } },
    ]
  }

  return (
    <aside className={'sidebar' + (p.focusMode ? ' hidden' : '')}>
      <h1>Eljohn<br />Manuscript</h1>
      <p className="tag">Local-only • Offline-first</p>

      <button className="primary" onClick={p.onNewProject}>+ New Project</button>

      <div className="row-between" style={{ marginTop: 12 }}>
        <h3>Projects</h3>
        <button className="mini" onClick={p.onOpenSettings} title="Settings">⚙</button>
      </div>
      {p.projects.map(pr => (
        <div key={pr.id} className={pr.id === p.projectId ? 'item active' : 'item'}>
          <span className="item-main" onClick={() => p.onSelectProject(pr.id)}>{pr.title}</span>
          <span className="item-actions">
            <button className="mini" onClick={e => { e.stopPropagation(); setProjMenu({ x: e.clientX, y: e.clientY, project: pr }) }} title="Project menu">⋯</button>
          </span>
        </div>
      ))}

      {projMenu && (
        <ContextMenu
          x={projMenu.x}
          y={projMenu.y}
          items={projectMenuItems(projMenu.project)}
          onClose={() => setProjMenu(null)}
        />
      )}

      {p.projectId && (
        <>
          <input
            className="search"
            placeholder="Search chapters..."
            value={p.search}
            onChange={e => p.onSearch(e.target.value)}
          />
          <ChapterList
            projectId={p.projectId!}
            chapters={p.chapters}
            chapterId={p.chapterId}
            filter={p.search}
            onChanged={p.onChanged}
            {...p.chapterCallbacks}
          />
          <div className="muted total">{p.totalWords.toLocaleString()} words total</div>
        </>
      )}
    </aside>
  )
}
