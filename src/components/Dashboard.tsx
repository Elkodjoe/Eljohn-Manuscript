import { useState } from 'react'
import type { Project, Chapter, Activity, HealthReport } from '../types'
import { PROJECT_STAGES } from '../types'
import { api } from '../lib/db'
import { ContextMenu, type MenuItem } from './ContextMenu'

type Props = {
  project: Project
  chapters: Chapter[]
  activity: Activity[]
  onChanged: () => void
  onJumpToChapter?: (id: string) => void
}

export default function Dashboard({ project, chapters, activity, onChanged, onJumpToChapter }: Props) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({
    title: project.title, author: project.author || '', subtitle: project.subtitle || '',
    isbn: project.isbn || '', copyright: project.copyright || '', word_goal: project.word_goal,
  })

  const totalWords = chapters.reduce((s, c) => s + (c.word_count || 0), 0)
  const goal = project.word_goal || 50000
  const pct = Math.min(100, Math.round((totalWords / goal) * 100))
  const finalCount = chapters.filter(c => c.status === 'final').length

  async function save() {
    await api.updateProject(project.id, form)
    setEditing(false)
    onChanged()
  }

  async function setStage(stage: string) {
    await api.updateProject(project.id, { current_stage: stage })
    onChanged()
  }

  // ---- one-click import ----
  const [importMenu, setImportMenu] = useState<{ x: number; y: number } | null>(null)
  const [importMsg, setImportMsg] = useState('')
  const [importBusy, setImportBusy] = useState(false)

  async function runImport(kind: 'md' | 'file') {
    setImportBusy(true)
    try {
      const r = kind === 'md'
        ? await api.importMarkdownFolder(project.id)
        : await api.importEljohnFile(project.id)
      if (r) {
        setImportMsg(`Imported ${r.count} chapters, ${r.words.toLocaleString()} words.`)
        onChanged()
      }
    } catch (err: any) {
      alert(err?.message || String(err))
    } finally {
      setImportBusy(false)
    }
  }

  const importItems: MenuItem[] = [
    { header: true, label: 'Import Book' },
    { label: 'Folder of Markdown (.md files)', onClick: () => runImport('md') },
    { label: 'Eljohn ZIP / JSON project', onClick: () => runImport('file') },
  ]

  // ---- one-click export ----
  const [exportMsg, setExportMsg] = useState('')
  const [exportBusy, setExportBusy] = useState(false)

  async function runExportZip() {
    setExportBusy(true)
    try {
      const r = await api.exportProjectZip(project.id)
      setExportMsg(`Exported ${r.count} chapters, ${r.words.toLocaleString()} words to ${r.path}`)
    } catch (err: any) {
      alert('Export failed: ' + (err?.message || err))
    } finally {
      setExportBusy(false)
    }
  }

  // ---- general tools: empty-chapter flags + project health check ----
  const emptyChapters = chapters.filter(c => (c.word_count || 0) === 0)
  const [health, setHealth] = useState<HealthReport | null>(null)
  const [healthBusy, setHealthBusy] = useState(false)

  async function runHealthCheck() {
    setHealthBusy(true)
    try {
      setHealth(await api.healthCheck(project.id))
    } catch (err: any) {
      alert('Health check failed: ' + (err?.message || err))
    } finally {
      setHealthBusy(false)
    }
  }

  return (
    <div className="panel">
      <div className="row-between">
        <h2>{project.title}</h2>
        <span>
          <button className="import-btn" disabled={importBusy} onClick={e => setImportMenu({ x: e.clientX, y: e.clientY })}>
            {importBusy ? 'Importing…' : 'Import Book'}
          </button>{' '}
          <button className="primary" disabled={exportBusy} onClick={runExportZip} title="ZIP with every chapter as .md + project.json + checksum manifest">
            {exportBusy ? 'Exporting…' : 'Export Book'}
          </button>{' '}
          <button className="mini" onClick={() => setEditing(!editing)}>{editing ? 'Cancel' : '✎ Edit details'}</button>
        </span>
      </div>
      {importMsg && <div className="health-ok">{importMsg}</div>}
      {exportMsg && <div className="health-ok" style={{ wordBreak: 'break-all' }}>{exportMsg}</div>}
      {project.subtitle && <p className="muted">{project.subtitle}</p>}

      {editing ? (
        <div className="form-grid">
          <label>Title<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
          <label>Subtitle<input value={form.subtitle} onChange={e => setForm({ ...form, subtitle: e.target.value })} /></label>
          <label>Author<input value={form.author} onChange={e => setForm({ ...form, author: e.target.value })} /></label>
          <label>ISBN<input value={form.isbn} onChange={e => setForm({ ...form, isbn: e.target.value })} /></label>
          <label>Copyright<input value={form.copyright} onChange={e => setForm({ ...form, copyright: e.target.value })} placeholder="© 2026 Emmanuel Kodjoe" /></label>
          <label>Word goal<input type="number" value={form.word_goal} onChange={e => setForm({ ...form, word_goal: Number(e.target.value) || 0 })} /></label>
          <button className="primary" onClick={save}>Save details</button>
        </div>
      ) : (
        <div className="stats">
          <div className="stat"><b>{chapters.length}</b><span>chapters</span></div>
          <div className="stat"><b>{totalWords.toLocaleString()}</b><span>words</span></div>
          <div className="stat"><b>{finalCount}/{chapters.length}</b><span>final</span></div>
          <div className="stat"><b>{pct}%</b><span>of goal</span></div>
        </div>
      )}

      <h3>Word goal progress</h3>
      <div className="progress"><div className="progress-fill" style={{ width: pct + '%' }} /></div>
      <p className="muted">{totalWords.toLocaleString()} of {goal.toLocaleString()} words</p>

      {emptyChapters.length > 0 && (
        <div className="health-warn">
          <b>{emptyChapters.length} empty chapter{emptyChapters.length === 1 ? '' : 's'} — may be import loss</b>
          {emptyChapters.map(c => (
            <div key={c.id} className="file-row">
              <span
                className="clickable empty-title"
                onClick={() => onJumpToChapter?.(c.id)}
              >{c.title}</span>
              <small>0w</small>
            </div>
          ))}
          <p className="muted">Open an empty chapter and use its "Restore" button (or right-click it in the chapter list) to recover the text from a JSON export or backup ZIP.</p>
        </div>
      )}

      <h3>Project health</h3>
      <button className="primary" disabled={healthBusy} onClick={runHealthCheck}>
        {healthBusy ? 'Checking…' : 'Check Project Health'}
      </button>
      {health && (
        <div className="health-report">
          <div className="muted">Checked {new Date(health.checkedAt).toLocaleString()} — {health.totals.chapters} chapters ({health.totals.numbered} numbered) · {health.totals.words.toLocaleString()} words · front matter {health.totals.front} · appendix {health.totals.appendix} · back matter {health.totals.back}</div>
          {health.emptyChapters.length > 0 && (
            <div className="health-warn">
              <b>Empty chapters ({health.emptyChapters.length})</b>
              {health.emptyChapters.map(c => (
                <div key={c.id} className="file-row">
                  <span className="clickable empty-title" onClick={() => onJumpToChapter?.(c.id)}>{c.title}</span>
                  <small>0w</small>
                </div>
              ))}
            </div>
          )}
          {health.outOfOrder.length > 0 && (
            <div className="health-warn">
              <b>Out-of-order chapters ({health.outOfOrder.length})</b>
              {health.outOfOrder.map(c => (
                <div key={c.id} className="file-row">
                  <span className="clickable empty-title" onClick={() => onJumpToChapter?.(c.id)}>{c.title}</span>
                </div>
              ))}
            </div>
          )}
          {health.duplicates.length > 0 && (
            <div className="health-warn">
              <b>Duplicate chapters ({health.duplicates.length} group{health.duplicates.length === 1 ? '' : 's'})</b>
              {health.duplicates.map(d => (
                <div key={d.hash} className="file-row">
                  <span>{d.chapters.map(c => `${c.title} (${c.words.toLocaleString()}w)`).join('  =  ')}</span>
                </div>
              ))}
              <p className="muted">Open the Quality tab to delete one copy — a backup is created first.</p>
            </div>
          )}
          {health.numberingGaps.length > 0 && (
            <div className="health-warn">
              <b>Missing chapter numbers: {health.numberingGaps.join(', ')}</b>
            </div>
          )}
          {health.emptyChapters.length === 0 && health.outOfOrder.length === 0 && health.duplicates.length === 0 && health.numberingGaps.length === 0 && (
            <div className="health-ok">No problems found: no empty chapters, no duplicates, no ordering or numbering gaps.</div>
          )}
        </div>
      )}

      <h3>Stage</h3>
      <div className="stages">
        {PROJECT_STAGES.map(s => (
          <button key={s} className={s === project.current_stage ? 'stage active' : 'stage'} onClick={() => setStage(s)}>{s}</button>
        ))}
      </div>

      <h3>Recent activity</h3>
      <div className="activity">
        {activity.length === 0 && <div className="muted">No activity yet.</div>}
        {activity.map(a => (
          <div key={a.id} className="activity-row">
            <span>{a.action}</span>
            <small>{new Date(a.created_at).toLocaleString()}</small>
          </div>
        ))}
      </div>

      {importMenu && (
        <ContextMenu x={importMenu.x} y={importMenu.y} items={importItems} onClose={() => setImportMenu(null)} />
      )}
    </div>
  )
}
