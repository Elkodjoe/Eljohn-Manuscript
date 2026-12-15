import type { Project, Chapter } from '../types'
import ChapterList from './ChapterList'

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
            <button className="mini" onClick={() => { if (confirm('Delete project "' + pr.title + '" and ALL its chapters? The folder moves to the Recycle Bin.')) p.onDeleteProject(pr.id) }}>✕</button>
          </span>
        </div>
      ))}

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
