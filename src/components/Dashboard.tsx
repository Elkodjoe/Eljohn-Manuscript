import { useState } from 'react'
import type { Project, Chapter, Activity } from '../types'
import { PROJECT_STAGES } from '../types'
import { api } from '../lib/db'

type Props = {
  project: Project
  chapters: Chapter[]
  activity: Activity[]
  onChanged: () => void
}

export default function Dashboard({ project, chapters, activity, onChanged }: Props) {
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

  return (
    <div className="panel">
      <div className="row-between">
        <h2>{project.title}</h2>
        <button className="mini" onClick={() => setEditing(!editing)}>{editing ? 'Cancel' : '✎ Edit details'}</button>
      </div>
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
    </div>
  )
}
