import type { Chapter } from '../types'
import { CHAPTER_STATUSES } from '../types'

type Props = {
  chapters: Chapter[]
  chapterId: string | null
  onSelect: (id: string) => void
  onAdd: () => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
  onMove: (id: string, dir: number) => void
  filter: string
}

export default function ChapterList({ chapters, chapterId, onSelect, onAdd, onRename, onDelete, onMove, filter }: Props) {
  const q = filter.toLowerCase()
  const shown = q ? chapters.filter(c => (c.title + ' ' + c.content_md).toLowerCase().includes(q)) : chapters
  return (
    <div className="chapterlist">
      <div className="row-between">
        <h3>Chapters</h3>
        <button className="mini" onClick={onAdd} title="Add chapter">+ Add</button>
      </div>
      {shown.map(c => (
        <div key={c.id} className={c.id === chapterId ? 'item active' : 'item'}>
          <span className="item-main" onClick={() => onSelect(c.id)}>
            <span className={'status-dot s-' + c.status} title={c.status} />
            {c.title}
            <small>{c.word_count.toLocaleString()}w</small>
          </span>
          <span className="item-actions">
            <button className="mini" onClick={() => onMove(c.id, -1)} title="Move up">↑</button>
            <button className="mini" onClick={() => onMove(c.id, 1)} title="Move down">↓</button>
            <button className="mini" onClick={() => { const t = prompt('Chapter title?', c.title); if (t && t.trim()) onRename(c.id, t.trim()) }} title="Rename">✎</button>
            <button className="mini" onClick={() => { if (confirm('Delete "' + c.title + '"? Its text is kept as a version.')) onDelete(c.id) }} title="Delete">✕</button>
          </span>
        </div>
      ))}
      {shown.length === 0 && <div className="muted">No chapters{filter ? ' match your search' : ' yet'}.</div>}
      <div className="legend">
        {CHAPTER_STATUSES.map(s => <span key={s}><span className={'status-dot s-' + s} /> {s}</span>)}
      </div>
    </div>
  )
}
