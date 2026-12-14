import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Chapter, Project, Version, Comment, TrackedChange, GlossaryTerm } from '../types'
import { CHAPTER_STATUSES } from '../types'
import { api, countWords } from '../lib/db'
import { mdToHtml } from '../lib/markdown'
import { diffLines } from '../lib/diff'
import { suggestImprovements, checkConnection, proofCheck, type Suggestion } from '../lib/localAi'
import Modal from './Modal'

type Props = {
  project: Project
  chapter: Chapter
  projectWords: number
  glossary: GlossaryTerm[]
  onChanged: () => void
  onToggleFocus: () => void
  focusMode: boolean
}

export default function Editor({ project, chapter, projectWords, glossary, onChanged, onToggleFocus, focusMode }: Props) {
  const [text, setText] = useState(chapter.content_md)
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty'>('saved')
  const [savedAt, setSavedAt] = useState<string>('')
  const [showPreview, setShowPreview] = useState(false)
  const [versions, setVersions] = useState<Version[]>([])
  const [showVersions, setShowVersions] = useState(false)
  const [diffFor, setDiffFor] = useState<Version | null>(null)
  const [comments, setComments] = useState<Comment[]>([])
  const [tracked, setTracked] = useState<TrackedChange[]>([])
  const [aiSuggestions, setAiSuggestions] = useState<Suggestion[]>([])
  const [aiMessage, setAiMessage] = useState('')
  const [proofIssues, setProofIssues] = useState<string[] | null>(null)
  const [suggestion, setSuggestion] = useState<{ term: string; x: number; y: number } | null>(null)
  const [modal, setModal] = useState<{ title: string; label: string; value: string; onOk: (text: string) => void } | null>(null)

  const taRef = useRef<HTMLTextAreaElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestText = useRef(text)
  latestText.current = text

  // reset when switching chapters
  useEffect(() => {
    flushSave()
    setText(chapter.content_md)
    setSaveState('saved')
    setDiffFor(null)
    setProofIssues(null)
    setAiSuggestions([])
    loadMetaData(chapter.id)
  }, [chapter.id])

  useEffect(() => { loadVersions(chapter.id) }, [chapter.id])

  const loadVersions = useCallback(async (cid: string) => {
    setVersions(await api.listVersions(project.id, cid))
  }, [project.id])

  const loadMetaData = useCallback(async (cid: string) => {
    setComments((await api.listComments(project.id)).filter((c: Comment) => c.chapter_id === cid))
    setTracked((await api.listTracked(project.id)).filter((t: TrackedChange) => t.chapter_id === cid))
  }, [project.id])

  // autosave: debounce 3s
  const save = useCallback(async () => {
    setSaveState('saving')
    await api.updateChapter(project.id, chapter.id, { content_md: latestText.current })
    setSaveState('saved')
    setSavedAt(new Date().toLocaleTimeString())
    onChanged()
  }, [project.id, chapter.id, onChanged])

  const flushSave = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null }
    if (latestText.current !== chapter.content_md && saveState !== 'saving') {
      api.updateChapter(project.id, chapter.id, { content_md: latestText.current }).then(() => onChanged())
    }
  }, [project.id, chapter.id, chapter.content_md, saveState, onChanged])

  function onTextChange(v: string) {
    setText(v)
    setSaveState('dirty')
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => { timerRef.current = null; save() }, 3000)

    // glossary autocomplete
    const ta = taRef.current
    if (ta) {
      const upto = v.slice(0, ta.selectionStart)
      const wordMatch = upto.match(/(\w{3,})$/)
      if (wordMatch) {
        const term = glossary.find(g => g.term.toLowerCase().startsWith(wordMatch[1].toLowerCase()) && g.term.toLowerCase() !== wordMatch[1].toLowerCase())
        if (term) {
          const pos = ta.getBoundingClientRect()
          setSuggestion({ term: term.term, x: Math.min(pos.width - 220, 300), y: 40 })
          return
        }
      }
      setSuggestion(null)
    }
  }

  function acceptSuggestion() {
    if (!suggestion || !taRef.current) return
    const ta = taRef.current
    const pos = ta.selectionStart
    const upto = text.slice(0, pos)
    const m = upto.match(/(\w{3,})$/)
    if (m) {
      const start = pos - m[1].length
      const next = text.slice(0, start) + suggestion.term + text.slice(pos)
      onTextChange(next)
      setTimeout(() => { ta.focus(); ta.setSelectionRange(start + suggestion.term.length, start + suggestion.term.length) }, 0)
    }
    setSuggestion(null)
  }

  // ---- toolbar / keyboard ----
  function wrapSelection(before: string, after: string = before, placeholder = 'text') {
    const ta = taRef.current
    if (!ta) return
    const { selectionStart: s, selectionEnd: e } = ta
    const sel = text.slice(s, e) || placeholder
    const next = text.slice(0, s) + before + sel + after + text.slice(e)
    onTextChange(next)
    setTimeout(() => { ta.focus(); ta.setSelectionRange(s + before.length, s + before.length + sel.length) }, 0)
  }

  function linePrefix(prefix: string) {
    const ta = taRef.current
    if (!ta) return
    const s = ta.selectionStart
    const lineStart = text.lastIndexOf('\n', s - 1) + 1
    const next = text.slice(0, lineStart) + prefix + text.slice(lineStart)
    onTextChange(next)
    setTimeout(() => { ta.focus(); ta.setSelectionRange(s + prefix.length, s + prefix.length) }, 0)
  }

  function insertLink() {
    const ta = taRef.current
    if (!ta) return
    const { selectionStart: s, selectionEnd: e } = ta
    const sel = text.slice(s, e)
    const label = sel || 'link text'
    const snippet = `[${label}](url)`
    const next = text.slice(0, s) + snippet + text.slice(e)
    onTextChange(next)
    setTimeout(() => { ta.focus(); const u = s + label.length + 3; ta.setSelectionRange(u, u + 3) }, 0)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey
    if (!mod) return
    if (e.key === 's') { e.preventDefault(); doSaveVersion() }
    else if (e.key === 'b') { e.preventDefault(); wrapSelection('**') }
    else if (e.key === 'k') { e.preventDefault(); insertLink() }
  }

  // ---- versions ----
  async function doSaveVersion() {
    flushSave()
    await api.createVersion(project.id, chapter.id, chapter.title + ' — manual save')
    setVersions(await api.listVersions(project.id, chapter.id))
    setSaveState('saved')
    setSavedAt(new Date().toLocaleTimeString())
    onChanged()
  }

  async function restoreVersion(v: Version) {
    if (!confirm('Restore this version? Current text is kept as a version first.')) return
    await api.restoreVersion(project.id, v.id)
    setVersions(await api.listVersions(project.id, chapter.id))
    const fresh = (await api.openProject(project.id)).chapters.find((c: Chapter) => c.id === chapter.id)
    if (fresh) setText(fresh.content_md)
    onChanged()
  }

  // ---- comments & tracked changes on selection ----
  function getSelection(): { text: string; start: number; end: number } | null {
    const ta = taRef.current
    if (!ta) return null
    const s = ta.selectionStart, e = ta.selectionEnd
    if (s === e) return null
    return { text: text.slice(s, e), start: s, end: e }
  }

  async function addComment() {
    const sel = getSelection()
    const anchor = sel ? sel.text : ''
    setModal({
      title: anchor ? 'Comment on: "' + anchor.slice(0, 50) + (anchor.length > 50 ? '...' : '') + '"' : 'Add comment',
      label: 'Comment',
      value: '',
      onOk: async t => {
        setModal(null)
        if (!t.trim()) return
        await api.addComment(project.id, chapter.id, t.trim(), anchor)
        await loadMetaData(chapter.id)
      },
    })
  }

  async function suggestEdit() {
    const sel = getSelection()
    if (!sel) { alert('Select the text you want to replace first, then click Suggest Edit.'); return }
    setModal({
      title: 'Suggested edit',
      label: 'Replace "' + sel.text.slice(0, 60) + (sel.text.length > 60 ? '...' : '') + '" with:',
      value: sel.text,
      onOk: async rep => {
        setModal(null)
        if (!rep.trim() || rep === sel.text) return
        await api.addTracked(project.id, chapter.id, sel.text, rep.trim())
        await loadMetaData(chapter.id)
      },
    })
  }

  async function acceptTracked(t: TrackedChange) {
    await api.setTrackedStatus(project.id, t.id, 'accepted', true)
    await loadMetaData(chapter.id)
    const fresh = (await api.openProject(project.id)).chapters.find((c: Chapter) => c.id === chapter.id)
    if (fresh) setText(fresh.content_md)
    await loadVersions(chapter.id)
    onChanged()
  }

  async function rejectTracked(t: TrackedChange) {
    await api.setTrackedStatus(project.id, t.id, 'rejected', false)
    await loadMetaData(chapter.id)
  }

  // ---- AI (opt-in, suggestions only) ----
  async function askAi() {
    setAiMessage('Checking local AI...')
    const conn = await checkConnection()
    if (!conn.connected) { setAiMessage('Local AI not connected'); setAiSuggestions([]); return }
    const r = await suggestImprovements(text)
    setAiSuggestions(r.suggestions)
    setAiMessage(r.message || (r.suggestions.length ? '' : 'No suggestions.'))
  }

  function acceptAiSuggestion(s: Suggestion) {
    // Applied as a tracked suggestion note — human review stays in control
    setAiSuggestions(list => list.map(x => x === s ? { ...x, accepted: true } : x))
  }

  // ---- proof check (offline rules) ----
  function runProofCheck() {
    setProofIssues(proofCheck(text))
  }

  // ---- derived ----
  const words = countWords(text)
  const goal = project.word_goal || 50000
  const pct = Math.min(100, Math.round((words / goal) * 100))
  const previewHtml = useMemo(() => mdToHtml(text, glossary.map(g => g.term)), [text, glossary])
  const statusLabel = saveState === 'saving' ? 'Saving...' : saveState === 'dirty' ? 'Unsaved changes' : savedAt ? 'Saved • ' + savedAt : 'Saved'

  return (
    <div className="editor-wrap">
      {modal && (
        <Modal
          title={modal.title}
          fields={[{ key: 'text', label: modal.label, value: modal.value }]}
          okLabel="Save"
          onCancel={() => setModal(null)}
          onOk={v => modal.onOk(v.text)}
        />
      )}
      <div className="topbar">
        <span className="chapter-title">{chapter.title}</span>
        <select value={chapter.status} onChange={e => api.updateChapter(project.id, chapter.id, { status: e.target.value }).then(onChanged)}>
          {CHAPTER_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <span className={'save-state ' + saveState}>{statusLabel}</span>
        <span className="muted">{words.toLocaleString()} words • project {projectWords.toLocaleString()}</span>
        <div className="progress tiny"><div className="progress-fill" style={{ width: pct + '%' }} /></div>
        <button className="mini" onClick={() => setShowPreview(!showPreview)}>{showPreview ? 'Edit' : 'Preview'}</button>
        <button className="mini" onClick={onToggleFocus} title="Focus mode">{focusMode ? 'Show sidebar' : 'Focus'}</button>
      </div>

      <div className="toolbar">
        <button className="mini" onClick={() => wrapSelection('**')} title="Bold (Ctrl+B)"><b>B</b></button>
        <button className="mini" onClick={() => wrapSelection('*')} title="Italic"><i>I</i></button>
        <button className="mini" onClick={() => linePrefix('# ')}>H1</button>
        <button className="mini" onClick={() => linePrefix('## ')}>H2</button>
        <button className="mini" onClick={() => linePrefix('### ')}>H3</button>
        <button className="mini" onClick={() => linePrefix('> ')}>Quote</button>
        <button className="mini" onClick={() => linePrefix('- ')}>List</button>
        <button className="mini" onClick={insertLink} title="Link (Ctrl+K)">Link</button>
        <span className="sep" />
        <button className="mini" onClick={doSaveVersion} title="Ctrl+S">Save Version</button>
        <button className="mini" onClick={() => setShowVersions(!showVersions)}>Versions ({versions.length})</button>
        <button className="mini" onClick={addComment}>Comment</button>
        <button className="mini" onClick={suggestEdit}>Suggest Edit</button>
        <button className="mini" onClick={runProofCheck}>Proof Check</button>
        <button className="mini" onClick={askAi} title="Local AI only — off by default">AI Ideas</button>
      </div>

      {suggestion && (
        <div className="autocomplete" style={{ left: suggestion.x, top: suggestion.y }}>
          Glossary: <b>{suggestion.term}</b>
          <button className="mini" onClick={acceptSuggestion}>Tab → insert</button>
          <button className="mini" onClick={() => setSuggestion(null)}>✕</button>
        </div>
      )}

      {showVersions && (
        <div className="versions">
          <h3>Versions — {chapter.title}</h3>
          {versions.length === 0 && <div className="muted">No versions yet. Ctrl+S saves one.</div>}
          {versions.map(v => (
            <div key={v.id} className="version-row">
              <span className="version-label">{v.label}</span>
              <small>{new Date(v.created_at).toLocaleString()}</small>
              <button className="mini" onClick={() => setDiffFor(diffFor?.id === v.id ? null : v)}>Diff</button>
              <button className="mini" onClick={() => restoreVersion(v)}>Restore</button>
            </div>
          ))}
          {diffFor && (
            <div className="diff">
              <div className="row-between"><b>Diff: {diffFor.label}</b><button className="mini" onClick={() => setDiffFor(null)}>close</button></div>
              {diffLines(diffFor.content_md, text).map((l, i) => (
                <div key={i} className={'diff-line ' + l.type}>
                  <span className="diff-mark">{l.type === 'add' ? '+' : l.type === 'del' ? '−' : ' '}</span>
                  {l.text || ' '}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(comments.length > 0 || tracked.length > 0 || aiSuggestions.length > 0 || proofIssues !== null) && (
        <div className="meta-panels">
          {comments.length > 0 && (
            <div className="meta-panel">
              <h4>Comments</h4>
              {comments.map(c => (
                <div key={c.id} className={'meta-row' + (c.resolved ? ' resolved' : '')}>
                  <div>{c.text}{c.anchor_text && <small> — on "{c.anchor_text.slice(0, 40)}"</small>}</div>
                  <span>
                    <button className="mini" onClick={() => api.resolveComment(project.id, c.id, !c.resolved).then(() => loadMetaData(chapter.id))}>{c.resolved ? 'Reopen' : 'Resolve'}</button>
                    <button className="mini" onClick={() => api.deleteComment(project.id, c.id).then(() => loadMetaData(chapter.id))}>✕</button>
                  </span>
                </div>
              ))}
            </div>
          )}
          {tracked.length > 0 && (
            <div className="meta-panel">
              <h4>Tracked changes</h4>
              {tracked.map(t => (
                <div key={t.id} className={'meta-row status-' + t.status}>
                  <div>"{t.old_text.slice(0, 40)}" → "{t.new_text.slice(0, 40)}" <small>({t.status})</small></div>
                  <span>
                    {t.status === 'pending' && <>
                      <button className="mini" onClick={() => acceptTracked(t)}>Accept</button>
                      <button className="mini" onClick={() => rejectTracked(t)}>Reject</button>
                    </>}
                    <button className="mini" onClick={() => api.deleteTracked(project.id, t.id).then(() => loadMetaData(chapter.id))}>✕</button>
                  </span>
                </div>
              ))}
            </div>
          )}
          {aiSuggestions.length > 0 && (
            <div className="meta-panel">
              <h4>Local AI suggestions (nothing auto-applied)</h4>
              {aiSuggestions.map((s, i) => (
                <div key={i} className="meta-row">
                  <div>{s.text}</div>
                  <span>
                    {!s.accepted && !s.dismissed && <>
                      <button className="mini" onClick={() => acceptAiSuggestion(s)}>Accept</button>
                      <button className="mini" onClick={() => setAiSuggestions(list => list.map((x, j) => j === i ? { ...x, dismissed: true } : x))}>Dismiss</button>
                    </>}
                    {s.accepted && <small>accepted — copy into your text as you see fit</small>}
                  </span>
                </div>
              ))}
              {aiMessage && <div className="muted">{aiMessage}</div>}
            </div>
          )}
          {proofIssues !== null && (
            <div className="meta-panel">
              <h4>Proof corrections list</h4>
              {proofIssues.length === 0 && <div className="muted">No issues found by offline rules.</div>}
              {proofIssues.map((p, i) => <div key={i} className="meta-row"><div>{p}</div></div>)}
            </div>
          )}
        </div>
      )}

      {showPreview ? (
        <div className="preview" dangerouslySetInnerHTML={{ __html: previewHtml }} />
      ) : (
        <textarea
          ref={taRef}
          className="editor"
          value={text}
          onChange={e => onTextChange(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={flushSave}
          placeholder="Write here... Markdown supported. Autosaves every 3 seconds."
          spellCheck={true}
        />
      )}
    </div>
  )
}
