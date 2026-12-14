import { useState } from 'react'
import type { Project, Chapter, BackupInfo, ExportInfo } from '../types'
import { api } from '../lib/db'

type Props = {
  project: Project
  chapters: Chapter[]
  backups: BackupInfo[]
  exports: ExportInfo[]
  onChanged: () => void
  onRefreshArtifacts: () => void
}

export default function PublishingPanel({ project, chapters, backups, exports: exportList, onChanged, onRefreshArtifacts }: Props) {
  const [busy, setBusy] = useState('')
  const [snapshotName, setSnapshotName] = useState('')

  const allChaptersFinal = chapters.length > 0 && chapters.every(c => c.status === 'final')
  const checklist: { key: string; label: string; done: boolean }[] = [
    { key: 'check_cover', label: 'Cover designed', done: !!project.check_cover },
    { key: 'check_title', label: 'Title & metadata set', done: !!(project.title && project.isbn) },
    { key: 'check_chapters', label: 'All chapters final', done: allChaptersFinal },
    { key: 'check_proofed', label: 'Manuscript proofed', done: !!project.check_proofed },
  ]

  async function toggleCheck(key: string, done: boolean) {
    await api.updateProject(project.id, { [key]: done ? 1 : 0 })
    onChanged()
  }

  async function runExport(kind: string, fn: () => Promise<string | null>) {
    setBusy(kind)
    try {
      const path = await fn()
      if (path) alert('Exported: ' + path)
      onRefreshArtifacts()
    } catch (err: any) {
      alert('Export failed: ' + (err?.message || err))
    } finally {
      setBusy('')
    }
  }

  async function makeSnapshot() {
    if (!snapshotName.trim()) { alert('Give the snapshot a name.'); return }
    setBusy('snapshot')
    try {
      await api.createBackup(project.id, snapshotName.trim())
      setSnapshotName('')
      onRefreshArtifacts()
    } finally { setBusy('') }
  }

  async function restore(b: BackupInfo) {
    if (!confirm('Restore "' + b.file + '"? It will be added as a NEW project copy (nothing is overwritten).')) return
    setBusy('restore')
    try {
      const r = await api.restoreBackup(b.path)
      alert('Restored as project: ' + r.project.title)
      onChanged()
    } catch (err: any) {
      alert('Restore failed: ' + (err?.message || err))
    } finally { setBusy('') }
  }

  return (
    <div className="panel">
      <h2>Publishing</h2>

      <h3>Export</h3>
      <div className="btn-row">
        <button disabled={busy !== ''} onClick={() => runExport('docx', () => api.exportDocx(project.id, null, true))}>
          {busy === 'docx' ? 'Working...' : 'Whole book → DOCX'}
        </button>
        <button disabled={busy !== '' || !chapters.length} onClick={() => runExport('docxc', async () => {
          let last: string | null = null
          for (const c of chapters) last = await api.exportDocx(project.id, c.id, true)
          return last
        })}>{busy === 'docxc' ? 'Working...' : 'Per-chapter → DOCX'}</button>
        <button disabled={busy !== ''} onClick={() => runExport('pdf', () => api.exportPdf(project.id, true))}>
          {busy === 'pdf' ? 'Working...' : 'Whole book → PDF'}
        </button>
        <button disabled={busy !== ''} onClick={() => runExport('md', () => api.exportMarkdown(project.id))}>Whole book → Markdown</button>
        <button disabled={busy !== ''} onClick={() => runExport('json', () => api.exportJson(project.id))}>Project → JSON (full dump)</button>
      </div>
      <p className="muted">DOCX: Georgia 12pt, Title 22pt bold centered, H1 18pt bold, H2 14pt bold, 1.4 spacing. PDF: serif 12pt, 1.4 spacing, title page.</p>

      <h3>Metadata</h3>
      <div className="meta-grid">
        <div><small>Title</small><div>{project.title}</div></div>
        <div><small>Author</small><div>{project.author || '—'}</div></div>
        <div><small>ISBN</small><div>{project.isbn || '—'}</div></div>
        <div><small>Copyright</small><div>{project.copyright || '—'}</div></div>
      </div>

      <h3>Publishing checklist</h3>
      {checklist.map(c => (
        <label key={c.key} className="check-row">
          <input type="checkbox" checked={c.done} onChange={e => toggleCheck(c.key, e.target.checked)} />
          <span className={c.done ? 'done' : ''}>{c.label}</span>
        </label>
      ))}

      <h3>Exports folder</h3>
      {exportList.length === 0 && <div className="muted">No exports yet.</div>}
      {exportList.map(x => (
        <div key={x.path} className="file-row">
          <span>{x.file}</span>
          <small>{(x.size / 1024).toFixed(1)} KB</small>
          <button className="mini" onClick={() => api.openPath(x.path)}>Open</button>
          <button className="mini" onClick={() => api.showInFolder(x.path)}>Show</button>
        </div>
      ))}

      <h3>Preservation</h3>
      <div className="form-grid">
        <label>Snapshot name<input value={snapshotName} onChange={e => setSnapshotName(e.target.value)} placeholder="before-restructure" /></label>
        <button className="primary" onClick={makeSnapshot} disabled={busy !== ''}>{busy === 'snapshot' ? 'Working...' : 'Save named snapshot (ZIP)'}</button>
      </div>
      <p className="muted">An automatic backup is also created every time you close the app with a project open (last 20 kept).</p>
      {backups.length === 0 && <div className="muted">No backups yet.</div>}
      {backups.map(b => (
        <div key={b.path} className="file-row">
          <span>{b.file}</span>
          <small>{(b.size / 1024).toFixed(1)} KB</small>
          <button className="mini" disabled={busy !== ''} onClick={() => restore(b)}>{busy === 'restore' ? '...' : 'Restore'}</button>
          <button className="mini" onClick={() => api.showInFolder(b.path)}>Show</button>
          <button className="mini" onClick={() => { if (confirm('Delete this backup file?')) api.deleteBackup(b.path).then(onRefreshArtifacts) }}>✕</button>
        </div>
      ))}
    </div>
  )
}
