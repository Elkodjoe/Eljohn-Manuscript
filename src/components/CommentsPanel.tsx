import type { Chapter, Comment, TrackedChange } from '../types'
import { api } from '../lib/db'

type Props = {
  projectId: string
  chapters: Chapter[]
  comments: Comment[]
  tracked: TrackedChange[]
  onChanged: () => void
  onJumpToChapter: (id: string) => void
}

export default function CommentsPanel({ projectId, chapters, comments, tracked, onChanged, onJumpToChapter }: Props) {
  const chapterTitle = (id: string) => chapters.find(c => c.id === id)?.title || '(deleted chapter)'
  const openComments = comments.filter(c => !c.resolved)
  const openTracked = tracked.filter(t => t.status === 'pending')

  async function accept(t: TrackedChange) {
    await api.setTrackedStatus(projectId, t.id, 'accepted', true)
    onChanged()
  }
  async function reject(t: TrackedChange) {
    await api.setTrackedStatus(projectId, t.id, 'rejected', false)
    onChanged()
  }

  return (
    <div className="panel">
      <h2>Editing &amp; Review</h2>

      <h3>Proof corrections list</h3>
      <div className="stats">
        <div className="stat"><b>{openComments.length}</b><span>open comments</span></div>
        <div className="stat"><b>{openTracked.length}</b><span>pending edits</span></div>
        <div className="stat"><b>{comments.filter(c => c.resolved).length}</b><span>resolved</span></div>
      </div>

      <h3>Comments</h3>
      {comments.length === 0 && <div className="muted">No comments. Select text in the editor and click Comment.</div>}
      {comments.map(c => (
        <div key={c.id} className={'note' + (c.resolved ? ' resolved' : '')}>
          <div className="row-between">
            <b>{chapterTitle(c.chapter_id)}</b>
            <span>
              <button className="mini" onClick={() => api.resolveComment(projectId, c.id, !c.resolved).then(onChanged)}>{c.resolved ? 'Reopen' : 'Resolve'}</button>
              <button className="mini" onClick={() => api.deleteComment(projectId, c.id).then(onChanged)}>✕</button>
            </span>
          </div>
          <p>{c.text}</p>
          {c.anchor_text && <small>on "{c.anchor_text.slice(0, 60)}"</small>}
          <div><button className="mini" onClick={() => onJumpToChapter(c.chapter_id)}>Go to chapter →</button></div>
        </div>
      ))}

      <h3>Tracked changes</h3>
      {tracked.length === 0 && <div className="muted">No suggested edits. Select text in the editor and click Suggest Edit.</div>}
      {tracked.map(t => (
        <div key={t.id} className={'note status-' + t.status}>
          <div className="row-between">
            <b>{chapterTitle(t.chapter_id)}</b>
            <span>
              {t.status === 'pending' && <>
                <button className="mini" onClick={() => accept(t)}>Accept</button>
                <button className="mini" onClick={() => reject(t)}>Reject</button>
              </>}
              <button className="mini" onClick={() => api.deleteTracked(projectId, t.id).then(onChanged)}>✕</button>
            </span>
          </div>
          <p><span className="del">{t.old_text.slice(0, 60)}</span> → <span className="ins">{t.new_text.slice(0, 60)}</span></p>
          <small>{t.status} • {new Date(t.created_at).toLocaleString()}</small>
          <div><button className="mini" onClick={() => onJumpToChapter(t.chapter_id)}>Go to chapter →</button></div>
        </div>
      ))}
    </div>
  )
}
