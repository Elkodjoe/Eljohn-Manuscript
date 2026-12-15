import { useEffect, useState } from 'react'
import type { Chapter, Section } from '../types'
import { CHAPTER_STATUSES } from '../types'
import { api } from '../lib/db'

type Props = {
  projectId: string
  chapters: Chapter[]
  chapterId: string | null
  onSelect: (id: string) => void
  onAdd: () => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
  onMove: (id: string, dir: number) => void
  filter: string
  onChanged: () => void
}

const FRONT_MATTER_TEMPLATES: { name: string; title: string; content: string }[] = [
  { name: 'Title Page', title: 'Title Page', content: '<h1 class="st-title">BOOK TITLE</h1><p style="text-align:center">Subtitle</p><p style="text-align:center">Author Name</p>' },
  { name: 'Copyright Page', title: 'Copyright', content: '<p>Copyright © YEAR Author Name. All rights reserved.</p><p>ISBN:</p>' },
  { name: 'Dedication', title: 'Dedication', content: '<p style="text-align:center"><em>For...</em></p>' },
  { name: 'Preface', title: 'Preface', content: '<p></p>' },
  { name: 'Foreword', title: 'Foreword', content: '<p></p>' },
]

export default function ChapterList({ projectId, chapters, chapterId, onSelect, onAdd, onRename, onDelete, onMove, filter, onChanged }: Props) {
  const [sections, setSections] = useState<Section[]>([])
  const [wizardOpen, setWizardOpen] = useState(false)

  useEffect(() => {
    if (!projectId) { setSections([]); return }
    api.listSections(projectId).then(setSections).catch(() => setSections([]))
  }, [projectId, chapters.length])

  const q = filter.toLowerCase()
  const shown = q ? chapters.filter(c => (c.title + ' ' + c.content_md).toLowerCase().includes(q)) : chapters

  async function addVolume() {
    const title = prompt('Volume title:', `Volume ${sections.length + 1}`)
    if (title === null) return
    await api.createSection(projectId, title.trim() || `Volume ${sections.length + 1}`, 'volume')
    setSections(await api.listSections(projectId))
  }
  async function renameSection(s: Section) {
    const title = prompt('Rename volume:', s.title)
    if (title === null || !title.trim()) return
    await api.updateSection(projectId, s.id, { title: title.trim() })
    setSections(await api.listSections(projectId))
  }
  async function deleteSection(s: Section) {
    if (!confirm(`Delete volume "${s.title}"? Chapters inside it stay in the book, ungrouped.`)) return
    await api.deleteSection(projectId, s.id)
    setSections(await api.listSections(projectId))
    onChanged()
  }
  async function moveSection(s: Section, dir: number) {
    const ids = sections.map(x => x.id)
    const i = ids.indexOf(s.id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    setSections(await api.reorderSections(projectId, ids))
  }
  async function assignVolume(chapterId_: string, volumeId: string) {
    await api.updateChapter(projectId, chapterId_, { volume_id: volumeId })
    onChanged()
  }
  async function addFrontMatter(t: { name: string; title: string; content: string }) {
    await api.createChapter(projectId, t.title, 'front', '', t.content)
    setWizardOpen(false)
    onChanged()
  }
  async function addAppendix() {
    const title = prompt('Appendix title:', `Appendix ${chapters.filter(c => c.kind === 'appendix').length + 1}`)
    if (title === null) return
    await api.createChapter(projectId, title.trim(), 'appendix', '', '')
    onChanged()
  }

  const ungrouped = shown.filter(c => !(c.volume_id && sections.some(s => s.id === c.volume_id)))

  function chapterRow(c: Chapter) {
    return (
      <div key={c.id} className={c.id === chapterId ? 'item active' : 'item'}>
        <span className="item-main" onClick={() => onSelect(c.id)}>
          <span className={'status-dot s-' + c.status} title={c.status} />
          {c.kind === 'front' && <small className="kind-badge">front</small>}
          {c.kind === 'appendix' && <small className="kind-badge">appendix</small>}
          {c.title}
          <small>{c.word_count.toLocaleString()}w</small>
        </span>
        <span className="item-actions">
          {sections.length > 0 && c.kind !== 'front' && (
            <select
              className="mini vol-select"
              value={c.volume_id || ''}
              title="Move to volume"
              onChange={e => assignVolume(c.id, e.target.value)}
            >
              <option value="">— no volume —</option>
              {sections.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          )}
          <button className="mini" onClick={() => onMove(c.id, -1)} title="Move up">↑</button>
          <button className="mini" onClick={() => onMove(c.id, 1)} title="Move down">↓</button>
          <button className="mini" onClick={() => onRename(c.id, c.title)} title="Rename">✎</button>
          <button className="mini" onClick={() => { if (confirm('Delete "' + c.title + '"? Its text is kept as a version.')) onDelete(c.id) }} title="Delete">✕</button>
        </span>
      </div>
    )
  }

  return (
    <div className="chapterlist">
      <div className="row-between">
        <h3>Chapters</h3>
        <span>
          <button className="mini" onClick={onAdd} title="Add chapter">+ Add</button>{' '}
          <button className="mini" onClick={() => setWizardOpen(!wizardOpen)} title="Front matter wizard">Front</button>{' '}
          <button className="mini" onClick={addAppendix} title="Add appendix">Appx</button>
        </span>
      </div>

      {wizardOpen && (
        <div className="note">
          <p><b>Front matter wizard</b> — inserted before Chapter 1, excluded from chapter numbering.</p>
          {FRONT_MATTER_TEMPLATES.map(t => (
            <div key={t.name} className="file-row">
              <span>{t.name}</span>
              <button className="mini" onClick={() => addFrontMatter(t)}>Insert</button>
            </div>
          ))}
        </div>
      )}

      {sections.length > 0 && (
        <div className="row-between">
          <small className="muted">Volumes</small>
          <button className="mini" onClick={addVolume} title="Add volume">+ Volume</button>
        </div>
      )}
      {sections.map(s => (
        <div key={s.id} className="vol-block">
          <div className="vol-header">
            <b>{s.title}</b>
            <span className="item-actions">
              <button className="mini" onClick={() => moveSection(s, -1)} title="Move up">↑</button>
              <button className="mini" onClick={() => moveSection(s, 1)} title="Move down">↓</button>
              <button className="mini" onClick={() => renameSection(s)} title="Rename">✎</button>
              <button className="mini" onClick={() => deleteSection(s)} title="Delete volume">✕</button>
            </span>
          </div>
          {shown.filter(c => c.volume_id === s.id).map(chapterRow)}
          {shown.filter(c => c.volume_id === s.id).length === 0 && <div className="muted" style={{ paddingLeft: 10 }}>No chapters in this volume yet.</div>}
        </div>
      ))}
      {sections.length > 0 && ungrouped.length > 0 && <div className="vol-header"><b>Ungrouped</b></div>}
      {ungrouped.map(chapterRow)}
      {shown.length === 0 && <div className="muted">No chapters{filter ? ' match your search' : ' yet'}.</div>}
      <div className="legend">
        {CHAPTER_STATUSES.map(s => <span key={s}><span className={'status-dot s-' + s} /> {s}</span>)}
      </div>
    </div>
  )
}
