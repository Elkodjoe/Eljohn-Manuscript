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
  const [pendingImport, setPendingImport] = useState<{ name: string; payload: any } | null>(null)
  const [importReport, setImportReport] = useState('')

  async function pickImportFile() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = () => {
      const file = input.files && input.files[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = () => {
        try {
          const payload = JSON.parse(String(reader.result))
          if (!Array.isArray(payload.chapters)) { alert('This file has no "chapters" array — not an Eljohn project JSON.'); return }
          setPendingImport({ name: file.name, payload })
        } catch (err: any) {
          alert('Could not read JSON: ' + (err?.message || err))
        }
      }
      reader.readAsText(file)
    }
    input.click()
  }

  async function doImport() {
    if (!pendingImport) return
    setBusy('import')
    try {
      const count = pendingImport.payload.chapters.length
      const result = await api.importIntoProject(project.id, pendingImport.payload)
      setPendingImport(null)
      setImportReport(`Imported ${count} chapter(s) into "${(result as any).project.title}".`)
      onChanged()
    } catch (err: any) {
      alert('Import failed: ' + (err?.message || err))
    } finally {
      setBusy('')
    }
  }

  async function doEpub() {
    setBusy('epub')
    try {
      const r: any = await api.exportEpub(project.id)
      const warnings = (r.report?.warnings || []).length
      alert(`Exported EPUB: ${r.target}\n\nFiles: ${r.report.files.length} · chapters: ${r.report.chapterCount} · images: ${r.report.imageCount}`
        + (warnings ? `\n\nWarnings:\n- ${r.report.warnings.join('\n- ')}` : '\n\nStructure validation: mimetype, container.xml, content.opf, nav.xhtml, toc.ncx all present.'))
      onRefreshArtifacts()
    } catch (err: any) {
      alert('EPUB export failed: ' + (err?.message || err))
    } finally { setBusy('') }
  }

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
    if (!confirm('Restore "' + b.file + '"? It will be added as a NEW project copy (nothing is overwritten). Checksums are verified automatically.')) return
    setBusy('restore')
    try {
      const r = await api.restoreBackup(b.path)
      const v = (r as any).validation
      const note = v && v.hasManifest
        ? v.ok ? `\n\nIntegrity verified: ${v.checked} file(s), all checksums match.` : `\n\nWARNING: ${v.errors.join('; ')}`
        : ''
      alert('Restored as project: ' + r.project.title + note)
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
        <button className="big" disabled={busy !== ''} onClick={async () => {
          setBusy('zip')
          try {
            const r = await api.exportProjectZip(project.id)
            alert(`Exported ${r.count} chapters, ${r.words.toLocaleString()} words to ${r.path}`)
            onRefreshArtifacts()
          } catch (err: any) {
            alert('Export failed: ' + (err?.message || err))
          } finally { setBusy('') }
        }}>{busy === 'zip' ? 'Working...' : '⬇ Export Project ZIP'}</button>
        <button className="big" disabled={busy !== ''} onClick={() => runExport('docx', () => api.exportDocx(project.id, null, true))}>
          {busy === 'docx' ? 'Working...' : '⬇ Export DOCX'}
        </button>
        <button className="big" disabled={busy !== ''} onClick={doEpub}>
          {busy === 'epub' ? 'Working...' : '⬇ Export EPUB'}
        </button>
        <button className="big" disabled={busy !== ''} onClick={() => runExport('pdf', () => api.exportPdf(project.id, true))}>
          {busy === 'pdf' ? 'Working...' : '⬇ Export PDF'}
        </button>
      </div>
      <div className="btn-row">
        <button disabled={busy !== '' || !chapters.length} onClick={() => runExport('docxc', async () => {
          let last: string | null = null
          for (const c of chapters) last = await api.exportDocx(project.id, c.id, true)
          return last
        })}>{busy === 'docxc' ? 'Working...' : 'Per-chapter → DOCX'}</button>
        <button disabled={busy !== ''} onClick={() => runExport('html', () => api.exportHtml(project.id))}>Whole book → HTML</button>
        <button disabled={busy !== ''} onClick={() => runExport('txt', () => api.exportTxt(project.id))}>Whole book → TXT</button>
        <button disabled={busy !== ''} onClick={() => runExport('md', () => api.exportMarkdown(project.id))}>Whole book → Markdown</button>
        <button disabled={busy !== ''} onClick={() => runExport('json', () => api.exportJson(project.id))}>Project → JSON (full dump)</button>
      </div>
      <p className="muted">EPUB 3: XHTML chapters, nav + NCX TOC, data-URI images embedded, structure-checked on export. HTML/TXT: plain exports, formatting simplified.</p>

      <h3>Import JSON into this project</h3>
      {importReport && <div className="note"><p>{importReport}</p></div>}
      {pendingImport ? (
        <div className="note">
          <p><b>Import into {project.title}?</b></p>
          <p>
            {pendingImport.name} — {pendingImport.payload.chapters.length} chapter{pendingImport.payload.chapters.length === 1 ? '' : 's'} found
            {(pendingImport.payload.research || []).length > 0 && `, ${(pendingImport.payload.research).length} research note(s)`}
            {(pendingImport.payload.glossary || []).length > 0 && `, ${(pendingImport.payload.glossary).length} glossary term(s)`}.
            Chapters are appended after the existing ones. Nothing is overwritten.
          </p>
          <div className="btn-row">
            <button className="primary" disabled={busy !== ''} onClick={doImport}>{busy === 'import' ? 'Importing...' : 'Import here'}</button>
            <button onClick={() => setPendingImport(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="btn-row">
          <button disabled={busy !== ''} onClick={pickImportFile}>{busy === 'import' ? 'Working...' : 'Choose JSON file...'}</button>
        </div>
      )}

      <h3>Metadata</h3>
      <div className="meta-grid">
        <div><small>Title</small><div>{project.title}</div></div>
        <div><small>Author</small><div>{project.author || '—'}</div></div>
        <div><small>ISBN</small><div>{project.isbn || '—'}</div></div>
        <div><small>Copyright</small><div>{project.copyright || '—'}</div></div>
      </div>
      <div className="form-grid">
        <label>Language (EPUB metadata)
          <select
            value={(project as any).language || 'en'}
            onChange={e => api.updateProject(project.id, { language: e.target.value }).then(onChanged)}
          >
            <option value="en">English</option>
            <option value="fr">French</option>
            <option value="es">Spanish</option>
            <option value="de">German</option>
            <option value="pt">Portuguese</option>
            <option value="it">Italian</option>
            <option value="sw">Swahili</option>
            <option value="ar">Arabic</option>
            <option value="zh">Chinese</option>
          </select>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={!!(project as any).numbering_restart}
            onChange={e => api.updateProject(project.id, { numbering_restart: e.target.checked ? 1 : 0 }).then(onChanged)}
          />
          Restart chapter numbering each volume
        </label>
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
