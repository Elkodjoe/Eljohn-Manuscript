import { useState } from 'react'
import type { Chapter, ResearchNote } from '../types'
import { api } from '../lib/db'

type Props = {
  projectId: string
  chapters: Chapter[]
  notes: ResearchNote[]
  onChanged: () => void
  onJumpToChapter: (id: string) => void
}

export default function ResearchPanel({ projectId, chapters, notes, onChanged, onJumpToChapter }: Props) {
  const [filter, setFilter] = useState('')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [source, setSource] = useState('')
  const [tags, setTags] = useState('')

  async function add() {
    if (!title.trim()) return
    await api.addResearch(projectId, { title: title.trim(), content, source, tags: tags.split(',').map(t => t.trim()).filter(Boolean) })
    setTitle(''); setContent(''); setSource(''); setTags('')
    onChanged()
  }

  const q = filter.toLowerCase()
  const shown = q
    ? notes.filter(n => (n.title + ' ' + n.content + ' ' + (n.tags || '')).toLowerCase().includes(q))
    : notes

  return (
    <div className="panel">
      <h2>Research</h2>
      <div className="form-grid">
        <label>Note title<input value={title} onChange={e => setTitle(e.target.value)} placeholder="Character backstory, plot idea..." /></label>
        <label>Content<textarea rows={3} value={content} onChange={e => setContent(e.target.value)} /></label>
        <label>Source<input value={source} onChange={e => setSource(e.target.value)} placeholder="book, interview, memory..." /></label>
        <label>Tags (comma-separated)<input value={tags} onChange={e => setTags(e.target.value)} placeholder="plot, chapter-3" /></label>
        <button className="primary" onClick={add}>Add note</button>
      </div>

      <input className="search" placeholder="Filter notes..." value={filter} onChange={e => setFilter(e.target.value)} />

      {shown.map(n => (
        <div key={n.id} className="note">
          <div className="row-between">
            <b>{n.title}</b>
            <span>
              <select value={n.linked_chapter || ''} onChange={e => api.updateResearch(projectId, n.id, { linked_chapter: e.target.value }).then(onChanged)}>
                <option value="">Link to chapter...</option>
                {chapters.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
              <button className="mini" onClick={() => api.deleteResearch(projectId, n.id).then(onChanged)}>✕</button>
            </span>
          </div>
          {n.content && <p>{n.content}</p>}
          <div className="row-between">
            <small>{n.source && <>source: {n.source} • </>}{(n.tags || '') && <span className="tags">{n.tags.split(',').map((t, i) => <span key={i} className="tagchip">{t.trim()}</span>)}</span>}</small>
            {n.linked_chapter && <button className="mini" onClick={() => onJumpToChapter(n.linked_chapter!)}>Go to chapter →</button>}
          </div>
        </div>
      ))}
      {shown.length === 0 && <div className="muted">No research notes{filter ? ' match' : ' yet'}.</div>}
    </div>
  )
}
