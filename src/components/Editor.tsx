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

type HistoryEntry = { text: string; sel: number }

const FONT_SIZES = [10, 12, 14, 16, 18, 22]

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

  // Word-like editing state
  const [findOpen, setFindOpen] = useState(false)
  const [findText, setFindText] = useState('')
  const [replaceText, setReplaceText] = useState('')
  const [showReplace, setShowReplace] = useState(false)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [findIdx, setFindIdx] = useState(0)
  const [selWords, setSelWords] = useState(0)
  const [fontSize, setFontSize] = useState<number>(() => {
    const v = localStorage.getItem('eljohn-font-size')
    return v ? parseInt(v, 10) : 14
  })
  const [historyTick, setHistoryTick] = useState(0) // re-render undo/redo buttons

  const taRef = useRef<HTMLTextAreaElement>(null)
  const mirrorRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestText = useRef(text)
  latestText.current = text

  // custom undo/redo history
  const pastRef = useRef<HistoryEntry[]>([])
  const futureRef = useRef<HistoryEntry[]>([])
  const lastPushTime = useRef(0)
  const suppressHistory = useRef(false)

  // tracks the chapter the pending edits belong to, so a chapter switch
  // never writes the old chapter's text into the new chapter's row
  const prevChapterRef = useRef<{ id: string; content: string }>({ id: chapter.id, content: chapter.content_md })

  // reset when switching chapters
  useEffect(() => {
    const prev = prevChapterRef.current
    if (prev.id !== chapter.id) {
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null }
      if (latestText.current !== prev.content && saveState !== 'saving') {
        api.updateChapter(project.id, prev.id, { content_md: latestText.current }).then(() => onChanged())
      }
    }
    prevChapterRef.current = { id: chapter.id, content: chapter.content_md }
    setText(chapter.content_md)
    setSaveState('saved')
    setDiffFor(null)
    setProofIssues(null)
    setAiSuggestions([])
    pastRef.current = []
    futureRef.current = []
    setHistoryTick(t => t + 1)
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

  function pushHistory(prev: string, sel: number, coalesce: boolean) {
    if (suppressHistory.current) return
    const now = Date.now()
    if (coalesce && now - lastPushTime.current < 600 && pastRef.current.length > 0) {
      // merge rapid typing into one history step — keep the earliest snapshot
      return
    }
    pastRef.current.push({ text: prev, sel })
    if (pastRef.current.length > 200) pastRef.current.shift()
    lastPushTime.current = now
    futureRef.current = []
    setHistoryTick(t => t + 1)
  }

  // all text changes flow through here: history + autosave
  function applyText(next: string, opts: { coalesce?: boolean } = {}) {
    pushHistory(latestText.current, taRef.current?.selectionStart ?? 0, opts.coalesce ?? false)
    setText(next)
    setSaveState('dirty')
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => { timerRef.current = null; save() }, 3000)
  }

  function undo() {
    const prev = pastRef.current.pop()
    if (!prev) return
    futureRef.current.push({ text: latestText.current, sel: taRef.current?.selectionStart ?? 0 })
    lastPushTime.current = 0
    suppressHistory.current = true
    setText(prev.text)
    setSaveState('dirty')
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => { timerRef.current = null; save() }, 3000)
    setTimeout(() => {
      const ta = taRef.current
      if (ta) { ta.focus(); ta.setSelectionRange(prev.sel, prev.sel) }
      suppressHistory.current = false
    }, 0)
    setHistoryTick(t => t + 1)
  }

  function redo() {
    const nxt = futureRef.current.pop()
    if (!nxt) return
    pastRef.current.push({ text: latestText.current, sel: taRef.current?.selectionStart ?? 0 })
    lastPushTime.current = 0
    suppressHistory.current = true
    setText(nxt.text)
    setSaveState('dirty')
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => { timerRef.current = null; save() }, 3000)
    setTimeout(() => {
      const ta = taRef.current
      if (ta) { ta.focus(); ta.setSelectionRange(nxt.sel, nxt.sel) }
      suppressHistory.current = false
    }, 0)
    setHistoryTick(t => t + 1)
  }

  function onTextChange(v: string) {
    applyText(v, { coalesce: true })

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
      applyText(next)
      setTimeout(() => { ta.focus(); ta.setSelectionRange(start + suggestion.term.length, start + suggestion.term.length) }, 0)
    }
    setSuggestion(null)
  }

  // ---- clipboard buttons ----
  function doCopy() {
    const ta = taRef.current
    if (!ta || ta.selectionStart === ta.selectionEnd) return
    const sel = text.slice(ta.selectionStart, ta.selectionEnd)
    api.writeClipboard(sel)
  }

  async function doCut() {
    const ta = taRef.current
    if (!ta || ta.selectionStart === ta.selectionEnd) return
    const { selectionStart: s, selectionEnd: e } = ta
    api.writeClipboard(text.slice(s, e))
    const next = text.slice(0, s) + text.slice(e)
    applyText(next)
    setTimeout(() => { ta.focus(); ta.setSelectionRange(s, s) }, 0)
  }

  async function doPaste() {
    const ta = taRef.current
    if (!ta) return
    const clip = await api.readClipboard()
    if (!clip) return
    const s = ta.selectionStart, e = ta.selectionEnd
    const next = text.slice(0, s) + clip + text.slice(e)
    applyText(next)
    setTimeout(() => { ta.focus(); ta.setSelectionRange(s + clip.length, s + clip.length) }, 0)
  }

  // paste as plain text: textarea is already plain text, so strip markdown-facing artifacts
  async function doPastePlain() {
    const ta = taRef.current
    if (!ta) return
    const clip = await api.readClipboard()
    if (!clip) return
    const clean = clip.replace(/\r\n/g, '\n').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\u00A0/g, ' ')
    const s = ta.selectionStart, e = ta.selectionEnd
    const next = text.slice(0, s) + clean + text.slice(e)
    applyText(next)
    setTimeout(() => { ta.focus(); ta.setSelectionRange(s + clean.length, s + clean.length) }, 0)
  }

  // ---- toolbar / keyboard formatting ----
  function wrapSelection(before: string, after: string = before, placeholder = 'text') {
    const ta = taRef.current
    if (!ta) return
    const { selectionStart: s, selectionEnd: e } = ta
    const sel = text.slice(s, e) || placeholder
    const next = text.slice(0, s) + before + sel + after + text.slice(e)
    applyText(next)
    setTimeout(() => { ta.focus(); ta.setSelectionRange(s + before.length, s + before.length + sel.length) }, 0)
  }

  function linePrefix(prefix: string) {
    const ta = taRef.current
    if (!ta) return
    const s = ta.selectionStart
    const lineStart = text.lastIndexOf('\n', s - 1) + 1
    const next = text.slice(0, lineStart) + prefix + text.slice(lineStart)
    applyText(next)
    setTimeout(() => { ta.focus(); ta.setSelectionRange(s + prefix.length, s + prefix.length) }, 0)
  }

  function numberedList() {
    const ta = taRef.current
    if (!ta) return
    const { selectionStart: s, selectionEnd: e } = ta
    const lineStart = text.lastIndexOf('\n', s - 1) + 1
    const lineEnd = e >= text.length ? text.length : (text.indexOf('\n', e) === -1 ? text.length : text.indexOf('\n', e))
    const block = text.slice(lineStart, lineEnd)
    const numbered = block.split('\n').map((l, i) => `${i + 1}. ${l.replace(/^(\d+\.\s+|-\s+)/, '')}`).join('\n')
    const next = text.slice(0, lineStart) + numbered + text.slice(lineEnd)
    applyText(next)
    setTimeout(() => { ta.focus(); ta.setSelectionRange(lineStart, lineStart + numbered.length) }, 0)
  }

  function alignSelection(mode: 'left' | 'center' | 'right') {
    const ta = taRef.current
    if (!ta) return
    const { selectionStart: s, selectionEnd: e } = ta
    const sel = text.slice(s, e)
    if (!sel) return
    const wrapped = `<div align="${mode}">\n${sel}\n</div>`
    const next = text.slice(0, s) + wrapped + text.slice(e)
    applyText(next)
    setTimeout(() => { ta.focus(); ta.setSelectionRange(s, s + wrapped.length) }, 0)
  }

  function clearFormatting() {
    const ta = taRef.current
    if (!ta) return
    let { selectionStart: s, selectionEnd: e } = ta
    let target: string
    let whole = false
    if (s === e) { target = text; whole = true; s = 0; e = text.length } else { target = text.slice(s, e) }
    const stripped = target
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/~~(.+?)~~/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/<u>(.+?)<\/u>/g, '$1')
      .replace(/<div align="(left|center|right)">\n?([\s\S]*?)\n?<\/div>/g, '$2')
      .replace(/^#{1,3}\s+/gm, '')
      .replace(/^>\s?/gm, '')
      .replace(/^-\s+/gm, '')
      .replace(/^\d+\.\s+/gm, '')
    const next = whole ? stripped : text.slice(0, s) + stripped + text.slice(e)
    applyText(next)
    setTimeout(() => { ta.focus(); ta.setSelectionRange(s, s + stripped.length) }, 0)
  }

  function insertLink() {
    const ta = taRef.current
    if (!ta) return
    const { selectionStart: s, selectionEnd: e } = ta
    const sel = text.slice(s, e)
    const label = sel || 'link text'
    const snippet = `[${label}](url)`
    const next = text.slice(0, s) + snippet + text.slice(e)
    applyText(next)
    setTimeout(() => { ta.focus(); const u = s + label.length + 3; ta.setSelectionRange(u, u + 3) }, 0)
  }

  // ---- find & replace ----
  function getMatches(hay: string, needle: string): number[] {
    if (!needle) return []
    const out: number[] = []
    const h = caseSensitive ? hay : hay.toLowerCase()
    const n = caseSensitive ? needle : needle.toLowerCase()
    let i = h.indexOf(n)
    while (i !== -1) { out.push(i); i = h.indexOf(n, i + n.length) }
    return out
  }

  const matches = useMemo(() => getMatches(text, findText), [text, findText, caseSensitive])

  function openFind(withReplace: boolean) {
    setFindOpen(true)
    setShowReplace(withReplace)
    const ta = taRef.current
    if (ta && ta.selectionStart !== ta.selectionEnd) setFindText(text.slice(ta.selectionStart, ta.selectionEnd))
    setTimeout(() => document.getElementById('find-input')?.focus(), 0)
  }

  function closeFind() {
    setFindOpen(false)
    setShowReplace(false)
    setFindText('')
  }

  function focusMatch(idx: number) {
    if (matches.length === 0) return
    const wrapped = ((idx % matches.length) + matches.length) % matches.length
    setFindIdx(wrapped)
    const start = matches[wrapped]
    const ta = taRef.current
    if (ta) { ta.focus(); ta.setSelectionRange(start, start + findText.length) }
  }

  function replaceCurrent() {
    if (matches.length === 0 || !taRef.current) return
    const start = matches[findIdx % matches.length]
    const end = start + findText.length
    const next = text.slice(0, start) + replaceText + text.slice(end)
    applyText(next)
    setTimeout(() => {
      focusMatch(findIdx)
    }, 0)
  }

  async function replaceAll() {
    if (matches.length === 0) return
    // version safety net before a bulk change
    flushSave()
    await api.createVersion(project.id, chapter.id, 'Before Replace All')
    setVersions(await api.listVersions(project.id, chapter.id))
    const next = caseSensitive
      ? text.split(findText).join(replaceText)
      : replaceAllCaseInsensitive(text, findText, replaceText)
    applyText(next)
    setFindIdx(0)
  }

  function replaceAllCaseInsensitive(hay: string, needle: string, rep: string): string {
    if (!needle) return hay
    let out = ''
    let i = 0
    const h = hay.toLowerCase()
    const n = needle.toLowerCase()
    while (i < hay.length) {
      const f = h.indexOf(n, i)
      if (f === -1) { out += hay.slice(i); break }
      out += hay.slice(i, f) + rep
      i = f + n.length
    }
    return out
  }

  // ---- selection word count ----
  function onSelect() {
    const ta = taRef.current
    if (!ta) return
    const sel = text.slice(ta.selectionStart, ta.selectionEnd)
    setSelWords(countWords(sel))
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey
    if (!mod) return
    const k = e.key.toLowerCase()
    if (k === 's') { e.preventDefault(); doSaveVersion() }
    else if (k === 'b') { e.preventDefault(); wrapSelection('**') }
    else if (k === 'i') { e.preventDefault(); wrapSelection('*') }
    else if (k === 'u') { e.preventDefault(); wrapSelection('<u>', '</u>') }
    else if (k === 'k') { e.preventDefault(); insertLink() }
    else if (k === 'f') { e.preventDefault(); openFind(false) }
    else if (k === 'h') { e.preventDefault(); openFind(true) }
    else if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo() }
  }

  function changeFontSize(v: number) {
    setFontSize(v)
    localStorage.setItem('eljohn-font-size', String(v))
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
  const canUndo = historyTick >= 0 && pastRef.current.length > 0
  const canRedo = futureRef.current.length > 0

  // find-highlight mirror segments
  const mirrorSegments = useMemo(() => {
    if (!findOpen || !findText || matches.length === 0) return null
    const segs: { text: string; mark: boolean }[] = []
    let cur = 0
    for (const m of matches) {
      if (m > cur) segs.push({ text: text.slice(cur, m), mark: false })
      segs.push({ text: text.slice(m, m + findText.length), mark: true })
      cur = m + findText.length
    }
    if (cur < text.length) segs.push({ text: text.slice(cur), mark: false })
    return segs
  }, [findOpen, findText, matches, text])

  function syncMirrorScroll() {
    if (mirrorRef.current && taRef.current) {
      mirrorRef.current.scrollTop = taRef.current.scrollTop
      mirrorRef.current.scrollLeft = taRef.current.scrollLeft
    }
  }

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
        <span className="muted">
          {words.toLocaleString()} words{selWords > 0 ? ` • ${selWords.toLocaleString()} selected` : ''} • project {projectWords.toLocaleString()}
        </span>
        <div className="progress tiny"><div className="progress-fill" style={{ width: pct + '%' }} /></div>
        <select value={fontSize} onChange={e => changeFontSize(parseInt(e.target.value, 10))} title="Editor font size">
          {FONT_SIZES.map(s => <option key={s} value={s}>{s}px</option>)}
        </select>
        <button className="mini" onClick={() => setShowPreview(!showPreview)}>{showPreview ? 'Edit' : 'Preview'}</button>
        <button className="mini" onClick={onToggleFocus} title="Focus mode">{focusMode ? 'Show sidebar' : 'Focus'}</button>
      </div>

      <div className="toolbar">
        <button className="mini" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">↩ Undo</button>
        <button className="mini" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)">↪ Redo</button>
        <span className="sep" />
        <button className="mini" onClick={doCut} title="Cut (Ctrl+X)">Cut</button>
        <button className="mini" onClick={doCopy} title="Copy (Ctrl+C)">Copy</button>
        <button className="mini" onClick={doPaste} title="Paste (Ctrl+V)">Paste</button>
        <button className="mini" onClick={doPastePlain} title="Paste as plain text (Ctrl+Shift+V)">Paste Text</button>
        <span className="sep" />
        <button className="mini" onClick={() => wrapSelection('**')} title="Bold (Ctrl+B)"><b>B</b></button>
        <button className="mini" onClick={() => wrapSelection('*')} title="Italic (Ctrl+I)"><i>I</i></button>
        <button className="mini" onClick={() => wrapSelection('<u>', '</u>')} title="Underline (Ctrl+U)"><u>U</u></button>
        <button className="mini" onClick={() => wrapSelection('~~')} title="Strikethrough"><s>S</s></button>
        <button className="mini" onClick={() => linePrefix('# ')}>H1</button>
        <button className="mini" onClick={() => linePrefix('## ')}>H2</button>
        <button className="mini" onClick={() => linePrefix('### ')}>H3</button>
        <button className="mini" onClick={() => linePrefix('> ')}>Quote</button>
        <button className="mini" onClick={() => linePrefix('- ')}>List</button>
        <button className="mini" onClick={numberedList} title="Numbered list">1.</button>
        <button className="mini" onClick={insertLink} title="Link (Ctrl+K)">Link</button>
        <span className="sep" />
        <button className="mini" onClick={() => alignSelection('left')} title="Align left">⇤</button>
        <button className="mini" onClick={() => alignSelection('center')} title="Align center">↔</button>
        <button className="mini" onClick={() => alignSelection('right')} title="Align right">⇥</button>
        <button className="mini" onClick={clearFormatting} title="Clear formatting">Clear</button>
        <span className="sep" />
        <button className="mini" onClick={() => openFind(false)} title="Find (Ctrl+F)">Find</button>
        <button className="mini" onClick={() => openFind(true)} title="Find & Replace (Ctrl+H)">Replace</button>
        <span className="sep" />
        <button className="mini" onClick={doSaveVersion} title="Ctrl+S">Save Version</button>
        <button className="mini" onClick={() => setShowVersions(!showVersions)}>Versions ({versions.length})</button>
        <button className="mini" onClick={addComment}>Comment</button>
        <button className="mini" onClick={suggestEdit}>Suggest Edit</button>
        <button className="mini" onClick={runProofCheck}>Proof Check</button>
        <button className="mini" onClick={askAi} title="Local AI only — off by default">AI Ideas</button>
      </div>

      {findOpen && (
        <div className="find-bar">
          <input
            id="find-input"
            type="text"
            value={findText}
            onChange={e => { setFindText(e.target.value); setFindIdx(0) }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); focusMatch(findIdx + (e.shiftKey ? -1 : 1)) } if (e.key === 'Escape') closeFind() }}
            placeholder="Find..."
          />
          <span className="muted">{findText ? `${matches.length ? (findIdx % matches.length) + 1 : 0} of ${matches.length}` : ''}</span>
          <button className="mini" onClick={() => focusMatch(findIdx - 1)} disabled={matches.length === 0}>↑</button>
          <button className="mini" onClick={() => focusMatch(findIdx + 1)} disabled={matches.length === 0}>↓</button>
          <label className="muted"><input type="checkbox" checked={caseSensitive} onChange={e => { setCaseSensitive(e.target.checked); setFindIdx(0) }} /> Aa</label>
          {showReplace && (
            <>
              <input
                type="text"
                value={replaceText}
                onChange={e => setReplaceText(e.target.value)}
                placeholder="Replace with..."
                onKeyDown={e => { if (e.key === 'Escape') closeFind() }}
              />
              <button className="mini" onClick={replaceCurrent} disabled={matches.length === 0}>Replace</button>
              <button className="mini" onClick={replaceAll} disabled={matches.length === 0}>Replace All</button>
            </>
          )}
          <button className="mini" onClick={closeFind}>✕</button>
        </div>
      )}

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
        <div className="editor-stack" style={{ fontSize: fontSize + 'px' }}>
          {mirrorSegments && (
            <div ref={mirrorRef} className="editor-mirror" aria-hidden="true" style={{ fontSize: fontSize + 'px' }}>
              {mirrorSegments.map((seg, i) => seg.mark ? <mark key={i}>{seg.text}</mark> : <span key={i}>{seg.text}</span>)}
              {'\n'}
            </div>
          )}
          <textarea
            ref={taRef}
            className={'editor' + (mirrorSegments ? ' transparent-for-find' : '')}
            value={text}
            onChange={e => onTextChange(e.target.value)}
            onKeyDown={onKeyDown}
            onSelect={onSelect}
            onScroll={syncMirrorScroll}
            onBlur={flushSave}
            placeholder="Write here... Markdown supported. Autosaves every 3 seconds."
            spellCheck={true}
            style={{ fontSize: fontSize + 'px' }}
          />
        </div>
      )}
    </div>
  )
}
