import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Chapter, Project, Version, Comment, TrackedChange, GlossaryTerm } from '../types'
import { CHAPTER_STATUSES } from '../types'
import { api, countWords } from '../lib/db'
import { diffLines } from '../lib/diff'
import { suggestImprovements, checkConnection, proofCheck, type Suggestion } from '../lib/localAi'
import Modal from './Modal'
import PageSetupModal from './PageSetupModal'
import PrintPreview from './PrintPreview'
import { ContextMenu, type MenuItem } from './ContextMenu'
import { TRANSLATION_LANGS, translateWord } from '../lib/offlineWords'
import {
  mdToEditableHtml, htmlToText, countHtmlWords,
  buildOffsetMap, rangeForOffset, placeCaretAtOffset, caretTextOffset, type OffsetMap,
  applyFontSize, applyFontFamily, applyForeColor, applyHiliteColor, applyInline,
  selectedBlocks, setLineSpacing, setParagraphSpacing, setFirstLineIndent, changeIndent,
  clearAllFormatting, applyBlockStyle, currentBlockStyle, renumberFootnotes,
  buildTocHtml, insertHtmlAtCaret, makeTable, escapeHtml,
  parsePageSettings, type PageSettings,
} from '../lib/rich'

type Props = {
  project: Project
  chapter: Chapter
  projectWords: number
  glossary: GlossaryTerm[]
  onChanged: () => void
  onToggleFocus: () => void
  focusMode: boolean
}

type Snapshot = { html: string; caret: number }

const FONT_FAMILIES = ['Georgia', 'Times New Roman', 'Garamond', 'Arial', 'Calibri', 'Verdana', 'Courier New', 'Comic Sans MS']

const RIBBON_TABS: { key: string; label: string }[] = [
  { key: 'home', label: 'Home' },
  { key: 'font', label: 'Font' },
  { key: 'paragraph', label: 'Paragraph' },
  { key: 'styles', label: 'Styles' },
  { key: 'insert', label: 'Insert' },
  { key: 'page', label: 'Page Layout' },
  { key: 'view', label: 'View' },
]
const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 22, 28, 36, 48, 72]
const FONT_COLORS = ['#000000', '#c00000', '#0000cc', '#007a33', '#d4a017', '#7b2d8b', '#808080', '#ffffff']
const HILITE_COLORS = ['#ffff00', '#92d050', '#ffc0cb', '#00b0f0', '#ffa500', '#d9d9d9']
const STYLE_LABELS: [string, string][] = [
  ['normal', 'Normal'], ['title', 'Title'], ['h1', 'Heading 1'], ['h2', 'Heading 2'],
  ['h3', 'Heading 3'], ['quote', 'Quote'], ['caption', 'Caption'], ['code', 'Code'],
]

export default function Editor({ project, chapter, projectWords, glossary, onChanged, onToggleFocus, focusMode }: Props) {
  const [settings, setSettings] = useState<PageSettings>(() => parsePageSettings((project as any).page_settings))
  const [html, setHtml] = useState<string>(() => mdToEditableHtml(chapter.content_md, glossary.map(g => g.term)))
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'dirty'>('saved')
  const [savedAt, setSavedAt] = useState<string>('')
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

  const [findOpen, setFindOpen] = useState(false)
  const [findText, setFindText] = useState('')
  const [replaceText, setReplaceText] = useState('')
  const [showReplace, setShowReplace] = useState(false)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [findIdx, setFindIdx] = useState(0)
  const [selWords, setSelWords] = useState(0)
  const [historyTick, setHistoryTick] = useState(0)

  const [fontFamily, setFontFamily] = useState(settings.defaultFont)
  const [fontSize, setFontSize] = useState<number>(settings.defaultSize)
  const [styleName, setStyleName] = useState('normal')
  const [zoom, setZoom] = useState(1)
  const [showMarks, setShowMarks] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>('dark')
  const [view, setView] = useState<'draft' | 'pages'>('draft')
  const [showPageSetup, setShowPageSetup] = useState(false)
  const [showPrintPreview, setShowPrintPreview] = useState(false)
  const [colorMenu, setColorMenu] = useState<'font' | 'hilite' | null>(null)
  const [miniColorMenu, setMiniColorMenu] = useState<'font' | 'hilite' | null>(null)
  const [recentColors, setRecentColors] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('eljohn-recent-colors') || '[]') } catch { return [] }
  })

  // ---------- ribbon (Word-style minimise/expand) ----------
  const [ribbonMin, setRibbonMin] = useState<boolean>(() => localStorage.getItem('eljohn-ribbon-min') === '1')
  const [ribbonTab, setRibbonTab] = useState<string>(() => localStorage.getItem('eljohn-ribbon-tab') || 'home')
  const [peekTab, setPeekTab] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('eljohn-ribbon-collapsed') || '[]') } catch { return [] }
  })

  function setRibbonMinPersist(v: boolean) {
    setRibbonMin(v)
    if (!v) setPeekTab(null)
    localStorage.setItem('eljohn-ribbon-min', v ? '1' : '0')
  }
  function setRibbonTabPersist(t: string) {
    setRibbonTab(t)
    localStorage.setItem('eljohn-ribbon-tab', t)
  }
  function toggleGroupCollapse(g: string) {
    setCollapsed(prev => {
      const next = prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g]
      localStorage.setItem('eljohn-ribbon-collapsed', JSON.stringify(next))
      return next
    })
  }
  function onRibbonTabClick(t: string) {
    if (ribbonMin) setPeekTab(peekTab === t ? null : t)
    else setRibbonTabPersist(t)
  }
  const visibleTab: string | null = ribbonMin ? peekTab : ribbonTab

  // Ctrl+F1 toggles ribbon minimise/expand (Word parity)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'F1') {
        e.preventDefault()
        setRibbonMinPersist(!ribbonMin)
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [ribbonMin])

  // ---------- right-click context menu / mini toolbar / read aloud ----------
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const [miniBar, setMiniBar] = useState<{ x: number; y: number } | null>(null)
  const [defineInfo, setDefineInfo] = useState<{ x: number; y: number; word: string; defs: { pos: string; def: string; syns: string[] }[] } | null>(null)
  const [paraDialog, setParaDialog] = useState<{ x: number; y: number } | null>(null)
  const [paraAlign, setParaAlign] = useState('')
  const [paraLine, setParaLine] = useState('1')
  const [paraSpace, setParaSpace] = useState('0/0')
  const [paraIndent, setParaIndent] = useState(0)
  const [paraFirst, setParaFirst] = useState(false)
  const [raActive, setRaActive] = useState(false)
  const [raPaused, setRaPaused] = useState(false)
  const [raRate, setRaRate] = useState(1)
  const [raVoice, setRaVoice] = useState('')
  const [raVoices, setRaVoices] = useState<{ name: string; uri: string }[]>([])
  const [raIdx, setRaIdx] = useState(-1)
  const raSentsRef = useRef<{ text: string; start: number }[]>([])
  const raIdxRef = useRef(0)
  const raSearchRef = useRef(0)
  const raRateRef = useRef(1)
  const raVoiceRef = useRef('')
  const raGenRef = useRef(0)
  raRateRef.current = raRate
  raVoiceRef.current = raVoice

  function clearRaHighlight() {
    try { (window as any).CSS.highlights.delete('read-aloud') } catch { /* highlight API unavailable */ }
  }

  function highlightSentenceAt(map: OffsetMap, start: number, len: number) {
    try {
      const root = editRef.current
      const W = window as any
      if (!root || !W.Highlight || !W.CSS || !W.CSS.highlights) return
      const range = rangeForOffset(root, map, start, start + len)
      if (range) W.CSS.highlights.set('read-aloud', new W.Highlight(range))
    } catch { /* ignore */ }
  }

  function splitSentences(text: string): { text: string; start: number }[] {
    const out: { text: string; start: number }[] = []
    const re = /[^.!?]+[.!?]*/g
    let m: RegExpExecArray | null
    while ((m = re.exec(text)) !== null) {
      if (m[0].trim()) out.push({ text: m[0], start: m.index })
      if (re.lastIndex === m.index) re.lastIndex++
    }
    return out
  }

  useEffect(() => {
    const load = () => {
      const v = window.speechSynthesis?.getVoices?.() || []
      setRaVoices(v.map(x => ({ name: x.name, uri: x.voiceURI })))
    }
    load()
    window.speechSynthesis?.addEventListener?.('voiceschanged', load)
    return () => window.speechSynthesis?.removeEventListener?.('voiceschanged', load)
  }, [])

  function speakNext(map: OffsetMap) {
    const synth = window.speechSynthesis
    const gen = raGenRef.current
    const i = raIdxRef.current
    const sents = raSentsRef.current
    if (!synth || i >= sents.length) { stopReading(); return }
    setRaIdx(i)
    highlightSentenceAt(map, sents[i].start, sents[i].text.length)
    const u = new SpeechSynthesisUtterance(sents[i].text)
    u.rate = raRateRef.current
    const found = synth.getVoices().find(v => v.voiceURI === raVoiceRef.current)
    if (found) u.voice = found
    u.onend = () => {
      if (gen !== raGenRef.current) return
      raIdxRef.current = i + 1
      raSearchRef.current = sents[i].start + sents[i].text.length
      speakNext(map)
    }
    u.onerror = () => { if (gen === raGenRef.current) stopReading() }
    synth.speak(u)
  }

  function startReading(source: string, map: OffsetMap) {
    const synth = window.speechSynthesis
    if (!synth) { alert('Read Aloud is not available on this system.'); return }
    synth.cancel()
    const sents = splitSentences(source)
    if (!sents.length) return
    raGenRef.current++
    raSentsRef.current = sents
    raIdxRef.current = 0
    raSearchRef.current = 0
    setRaActive(true)
    setRaPaused(false)
    speakNext(map)
  }

  function stopReading() {
    raGenRef.current++
    window.speechSynthesis?.cancel()
    clearRaHighlight()
    setRaActive(false)
    setRaPaused(false)
    setRaIdx(-1)
    raIdxRef.current = 0
  }

  function readSelectionAloud() {
    const root = editRef.current
    const sel = window.getSelection()
    if (!root || !sel || sel.isCollapsed) return
    startReading(sel.toString(), buildOffsetMap(root))
  }

  function readBlockAloud() {
    const root = editRef.current
    if (!root) return
    const blocks = selectedBlocks(root)
    const text = blocks.map(b => b.textContent || '').join(' ')
    startReading(text || root.textContent || '', buildOffsetMap(root))
  }

  function readChapterAloud() {
    const root = editRef.current
    if (!root) return
    startReading(root.textContent || '', buildOffsetMap(root))
  }

  function togglePauseReading() {
    const synth = window.speechSynthesis
    if (!synth || !raActive) return
    if (raPaused) { synth.resume(); setRaPaused(false) }
    else { synth.pause(); setRaPaused(true) }
  }

  function currentWord(): string {
    const sel = window.getSelection()
    const t = sel ? sel.toString() : ''
    const m = t.match(/[A-Za-z][A-Za-z'-]*/)
    return m ? m[0] : ''
  }

  function expandToWord(): boolean {
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0) return false
    if (!sel.isCollapsed) return /[A-Za-z]/.test(sel.toString())
    sel.modify('extend', 'backward', 'word')
    let t = sel.toString()
    if (!/[A-Za-z]/.test(t)) {
      sel.collapseToStart()
      sel.modify('extend', 'forward', 'word')
      t = sel.toString()
    }
    if (!/[A-Za-z]/.test(t)) { sel.collapseToStart(); return false }
    return true
  }

  function replaceSelectionWith(text: string) {
    const sel = window.getSelection()
    const root = editRef.current
    if (!sel || !root || sel.rangeCount === 0) return
    const range = sel.getRangeAt(0)
    if (!root.contains(range.commonAncestorContainer)) return
    root.focus()
    range.deleteContents()
    range.insertNode(document.createTextNode(text))
    onInput()
  }

  function translateSubmenu(word: string): MenuItem[] {
    if (!word) return [{ label: 'Translation requires selection', disabled: true }]
    return TRANSLATION_LANGS.map(lang => {
      const tr = translateWord(lang, word)
      return {
        label: lang + (tr ? ': ' + tr : ': not in offline dictionary'),
        disabled: !tr,
        submenu: tr ? [
          { label: tr, header: true },
          { label: 'Copy Translation', onClick: () => { api.writeClipboard(tr) } },
          { label: 'Replace with Translation', onClick: () => replaceSelectionWith(tr) },
        ] : undefined,
      }
    })
  }

  async function openContextMenu(x: number, y: number, expandAtPoint: boolean) {
    if (view === 'pages') return
    const root = editRef.current
    if (!root) return
    root.focus()
    const sel = window.getSelection()
    const inRoot = sel && sel.rangeCount > 0 && root.contains(sel.getRangeAt(0).commonAncestorContainer)
    if (expandAtPoint && inRoot && sel!.isCollapsed) {
      const r = document.caretRangeFromPoint(x, y)
      if (r && root.contains(r.startContainer)) {
        sel!.removeAllRanges()
        sel!.addRange(r)
      }
    }
    if (inRoot && sel!.isCollapsed) expandToWord()
    const selText = (window.getSelection()?.toString() || '').trim()
    const word = currentWord()
    const syns = word ? await api.synLookup(word) : []

    const items: MenuItem[] = []
    items.push({ label: 'Undo', hint: 'Ctrl+Z', disabled: !canUndo, onClick: () => undo() })
    items.push({ label: 'Redo', hint: 'Ctrl+Y', disabled: !canRedo, onClick: () => redo() })
    items.push({ separator: true })
    if (selText) {
      items.push({ label: 'Cut', hint: 'Ctrl+X', onClick: () => doCut() })
      items.push({ label: 'Copy', hint: 'Ctrl+C', onClick: () => doCopy() })
    }
    items.push({ label: 'Paste', hint: 'Ctrl+V', onClick: () => doPaste() })
    items.push({ label: 'Paste as Plain Text', hint: 'Ctrl+Shift+V', onClick: () => doPastePlain() })
    if (selText) {
      items.push({ separator: true })
      items.push({
        label: 'Synonyms',
        submenu: syns.length
          ? syns.map((s: string) => ({ label: s, onClick: () => replaceSelectionWith(s) }))
          : [{ label: 'No synonyms', disabled: true }],
      })
      items.push({ label: 'Translate', submenu: translateSubmenu(word) })
      items.push({
        label: 'Define',
        disabled: !word,
        onClick: async () => {
          const r = await api.dictLookup(word)
          setDefineInfo({ x, y, word, defs: r.defs })
        },
      })
      items.push({
        label: 'Read Aloud',
        submenu: [
          { label: 'Read Selection Aloud', onClick: () => readSelectionAloud() },
          { label: 'Read Paragraph Aloud', onClick: () => readBlockAloud() },
          { label: 'Read Chapter Aloud', onClick: () => readChapterAloud() },
          { label: 'Stop Reading', disabled: !raActive, onClick: () => stopReading() },
        ],
      })
    }
    items.push({ separator: true })
    items.push({
      label: 'Font',
      submenu: [
        { label: 'Font Family', submenu: FONT_FAMILIES.map(f => ({ label: f, onClick: () => doFontFamily(f) })) },
        { label: 'Font Size', submenu: FONT_SIZES.map(s => ({ label: String(s), onClick: () => doFontSize(s) })) },
        { separator: true },
        { label: 'Bold', hint: 'Ctrl+B', onClick: () => fmt('bold') },
        { label: 'Italic', hint: 'Ctrl+I', onClick: () => fmt('italic') },
        { label: 'Underline', hint: 'Ctrl+U', onClick: () => fmt('underline') },
        { label: 'Strikethrough', onClick: () => fmt('strikeThrough') },
        { separator: true },
        { label: 'Font Color', submenu: FONT_COLORS.map(c => ({ label: c, swatch: c, onClick: () => doForeColor(c) })) },
        { label: 'Highlight', submenu: [...HILITE_COLORS.map(c => ({ label: c, swatch: c, onClick: () => doHiliteColor(c) })), { label: 'No Highlight', onClick: () => doHiliteColor('transparent') }] },
        { label: 'Clear Formatting', onClick: () => { editRef.current?.focus(); clearAllFormatting(editRef.current!); onInput() } },
      ],
    })
    items.push({ label: 'Paragraph...', onClick: () => setParaDialog({ x, y }) })
    items.push({ label: 'Styles', submenu: STYLE_LABELS.map(([v, l]) => ({ label: l, onClick: () => doBlockStyle(v) })) })
    items.push({ label: 'Bulleted List', onClick: () => fmt('insertUnorderedList') })
    items.push({ label: 'Numbered List', onClick: () => fmt('insertOrderedList') })
    items.push({ separator: true })
    items.push({ label: 'Select All', hint: 'Ctrl+A', onClick: () => { editRef.current?.focus(); document.execCommand('selectAll') } })
    items.push({ label: 'Find', hint: 'Ctrl+F', onClick: () => openFind(false) })
    items.push({ label: 'Replace', hint: 'Ctrl+H', onClick: () => openFind(true) })
    items.push({ separator: true })
    items.push({ label: 'Insert Comment', onClick: () => addComment() })
    items.push({ label: 'Insert Footnote', onClick: () => insertFootnote() })
    items.push({ label: 'Insert Link', hint: 'Ctrl+K', onClick: () => insertLink() })
    setCtxMenu({ x, y, items })
  }

  // mini toolbar appears while text is selected in the editor
  useEffect(() => {
    function onSelChange() {
      if (view === 'pages') { setMiniBar(null); return }
      const sel = window.getSelection()
      const root = editRef.current
      if (!sel || sel.isCollapsed || sel.rangeCount === 0 || !root || !root.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        setMiniBar(null)
        return
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect()
      if (!rect.width && !rect.height) { setMiniBar(null); return }
      setMiniBar({ x: rect.left + rect.width / 2, y: rect.top })
    }
    document.addEventListener('selectionchange', onSelChange)
    return () => document.removeEventListener('selectionchange', onSelChange)
  }, [view])

  function applyParaDialog() {
    const root = editRef.current
    if (!root) return
    root.focus()
    const blocks = selectedBlocks(root)
    if (paraAlign) doAlign(paraAlign as 'left' | 'center' | 'right' | 'justify')
    if (blocks.length) {
      if (paraLine) setLineSpacing(blocks, paraLine)
      const [b, a] = paraSpace.split('/')
      setParagraphSpacing(blocks, b ? b + 'pt' : '', a ? a + 'pt' : '')
      if (paraIndent !== 0) changeIndent(blocks, paraIndent)
      if (paraFirst) setFirstLineIndent(blocks, true)
    }
    onInput()
    setParaDialog(null)
  }


  const editRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestHtml = useRef(html)
  latestHtml.current = html

  const pastRef = useRef<Snapshot[]>([])
  const futureRef = useRef<Snapshot[]>([])
  const snapshotRef = useRef(html) // html before the current mutation burst
  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const suppressHistory = useRef(false)

  const prevChapterRef = useRef<{ id: string; content: string }>({ id: chapter.id, content: chapter.content_md })
  const mapRef = useRef<OffsetMap | null>(null)

  // ---------- load chapter (migrate legacy markdown) ----------
  useEffect(() => {
    const prev = prevChapterRef.current
    if (prev.id !== chapter.id) {
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null }
      if (latestHtml.current !== prev.content && saveState !== 'saving' && shouldSaveContent(latestHtml.current, prev.content)) {
        api.updateChapter(project.id, prev.id, { content_md: latestHtml.current }).then(() => onChanged())
      }
    }
    prevChapterRef.current = { id: chapter.id, content: chapter.content_md }
    const loaded = mdToEditableHtml(chapter.content_md, glossary.map(g => g.term))
    setHtml(loaded)
    snapshotRef.current = loaded
    pastRef.current = []
    futureRef.current = []
    setSaveState('saved')
    setDiffFor(null)
    setProofIssues(null)
    setAiSuggestions([])
    setHistoryTick(t => t + 1)
    loadMetaData(chapter.id)
  }, [chapter.id])

  useEffect(() => { loadVersions(chapter.id) }, [chapter.id])

  const loadVersions = useCallback(async (cid: string) => {
    setVersions(await api.listVersions(project.id, cid))
  }, [project.id])

  const loadMetaData = useCallback(async (cid: string) => {
    setComments((await api.listComments(project.id)).filter((c: Comment) => c.chapter_id === cid))
    setTracked((await api.listTracked(project.id)).filter((t: TrackedChange) => c2t(t).chapter_id === cid))
  }, [project.id])

  function c2t(t: TrackedChange) { return t }

  // ---------- undo/redo history over HTML snapshots ----------
  useEffect(() => {
    const root = editRef.current
    if (!root) return
    const obs = new MutationObserver(() => {
      if (suppressHistory.current) return
      if (burstTimer.current) clearTimeout(burstTimer.current)
      burstTimer.current = setTimeout(() => {
        burstTimer.current = null
        const pre = snapshotRef.current
        const now = latestHtml.current
        if (pre === now) return
        pastRef.current.push({ html: pre, caret: 0 })
        if (pastRef.current.length > 100) pastRef.current.shift()
        futureRef.current = []
        snapshotRef.current = now
        setHistoryTick(t => t + 1)
      }, 350)
    })
    obs.observe(root, { childList: true, characterData: true, subtree: true })
    return () => obs.disconnect()
  }, [chapter.id])

  function setEditorHtml(h: string, caret?: number) {
    const root = editRef.current
    suppressHistory.current = true
    setHtml(h)
    snapshotRef.current = h
    if (root) {
      root.innerHTML = h
      renumberFootnotes(root)
    }
    setTimeout(() => {
      if (root && caret !== undefined) placeCaretAtOffset(root, caret)
      suppressHistory.current = false
    }, 0)
  }

  function undo() {
    const prev = pastRef.current.pop()
    if (!prev) return
    const root = editRef.current
    const caret = root ? caretTextOffset(root) : 0
    futureRef.current.push({ html: latestHtml.current, caret })
    markDirty()
    setEditorHtml(prev.html, prev.caret)
    setHistoryTick(t => t + 1)
  }

  function redo() {
    const nxt = futureRef.current.pop()
    if (!nxt) return
    const root = editRef.current
    const caret = root ? caretTextOffset(root) : 0
    pastRef.current.push({ html: latestHtml.current, caret })
    markDirty()
    setEditorHtml(nxt.html, nxt.caret)
    setHistoryTick(t => t + 1)
  }

  // ---------- empty-save guard: never silently save blank over real text ----------
  const emptyDeclineRef = useRef<string | null>(null)
  function shouldSaveContent(nextHtml: string, prevContent: string): boolean {
    const nextPlain = htmlToText(nextHtml).trim()
    const prevPlain = htmlToText(prevContent || '').trim()
    if (!nextPlain && prevPlain) {
      if (emptyDeclineRef.current === nextHtml) return false
      if (!confirm('This chapter is now empty. Save anyway?\n\nCancel keeps the previous text in the project.')) {
        emptyDeclineRef.current = nextHtml
        return false
      }
    }
    emptyDeclineRef.current = null
    return true
  }

  // ---------- autosave ----------
  const save = useCallback(async () => {
    if (!shouldSaveContent(latestHtml.current, chapter.content_md)) return
    setSaveState('saving')
    await api.updateChapter(project.id, chapter.id, { content_md: latestHtml.current })
    setSaveState('saved')
    setSavedAt(new Date().toLocaleTimeString())
    onChanged()
  }, [project.id, chapter.id, onChanged])

  function markDirty() {
    setSaveState('dirty')
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => { timerRef.current = null; save() }, 3000)
  }

  const flushSave = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null }
    if (latestHtml.current !== chapter.content_md && saveState !== 'saving' && shouldSaveContent(latestHtml.current, chapter.content_md)) {
      api.updateChapter(project.id, chapter.id, { content_md: latestHtml.current }).then(() => onChanged())
    }
  }, [project.id, chapter.id, chapter.content_md, saveState, onChanged])

  // ---------- editor events ----------
  function onInput() {
    const root = editRef.current
    if (!root) return
    setHtml(root.innerHTML)
    renumberFootnotes(root)
    markDirty()
    glossarySuggest(root)
  }

  function glossarySuggest(root: HTMLDivElement) {
    const off = caretTextOffset(root)
    const map = buildOffsetMap(root)
    mapRef.current = map
    const upto = map.text.slice(0, off)
    const m = upto.match(/(\w{3,})$/)
    if (m) {
      const term = glossary.find(g => g.term.toLowerCase().startsWith(m[1].toLowerCase()) && g.term.toLowerCase() !== m[1].toLowerCase())
      if (term) { setSuggestion({ term: term.term, x: 300, y: 40 }); return }
    }
    setSuggestion(null)
  }

  function acceptSuggestion() {
    const root = editRef.current
    if (!suggestion || !root) return
    const map = buildOffsetMap(root)
    const off = caretTextOffset(root)
    const m = map.text.slice(0, off).match(/(\w{3,})$/)
    if (m) {
      const range = rangeForOffset(root, map, off - m[1].length, off)
      if (range) {
        range.deleteContents()
        range.insertNode(document.createTextNode(suggestion.term))
        placeCaretAtOffset(root, off - m[1].length + suggestion.term.length)
        onInput()
      }
    }
    setSuggestion(null)
  }

  function onSelectChange() {
    const root = editRef.current
    if (!root) return
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0 || !root.contains(sel.anchorNode)) { setSelWords(0); return }
    const s = sel.toString()
    setSelWords(countWords(s))
    setStyleName(currentBlockStyle(root) as any)
  }

  useEffect(() => {
    document.addEventListener('selectionchange', onSelectChange)
    return () => document.removeEventListener('selectionchange', onSelectChange)
  })

  async function doCopy() { document.execCommand('copy') }
  async function doCut() { document.execCommand('cut'); onInput() }
  async function doPaste() {
    const clipHtml = await (api as any).readClipboardHtml?.()
    if (clipHtml) { insertHtmlAtCaret(editRef.current!, clipHtml); onInput(); return }
    await doPastePlain()
  }
  async function doPastePlain() {
    const clip = await api.readClipboard()
    if (!clip) return
    const clean = clip.replace(/\r\n/g, '\n').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\u00A0/g, ' ')
    const paras = clean.split(/\n{2,}/).map((p: string) =>
      '<p>' + p.split('\n').map((l: string) => escapeHtml(l) || '<br>').join('<br>') + '</p>'
    ).join('')
    insertHtmlAtCaret(editRef.current!, paras)
    onInput()
  }

  function onPaste(e: React.ClipboardEvent) {
    e.preventDefault()
    const dt = e.clipboardData
    const h = dt.getData('text/html')
    if (h) {
      insertHtmlAtCaret(editRef.current!, h)
      onInput()
    } else {
      const t = dt.getData('text/plain')
      if (t) {
        const paras = t.split(/\n{2,}/).map((p: string) =>
          '<p>' + p.split('\n').map((l: string) => escapeHtml(l) || '<br>').join('<br>') + '</p>'
        ).join('')
        insertHtmlAtCaret(editRef.current!, paras)
        onInput()
      }
    }
  }

  // ---------- formatting ----------
  function fmt(cmd: string) {
    editRef.current?.focus()
    applyInline(cmd)
    onInput()
  }

  function doFontSize(px: number) {
    setFontSize(px)
    editRef.current?.focus()
    applyFontSize(editRef.current!, px)
    onInput()
  }

  function doFontFamily(f: string) {
    setFontFamily(f)
    editRef.current?.focus()
    applyFontFamily(editRef.current!, f)
    onInput()
  }

  function doForeColor(c: string) {
    editRef.current?.focus()
    applyForeColor(c)
    pushRecentColor(c)
    setColorMenu(null)
    onInput()
  }

  function doHiliteColor(c: string) {
    editRef.current?.focus()
    applyHiliteColor(c)
    if (c) pushRecentColor(c)
    setColorMenu(null)
    onInput()
  }

  function pushRecentColor(c: string) {
    setRecentColors(list => {
      const next = [c, ...list.filter(x => x !== c)].slice(0, 6)
      localStorage.setItem('eljohn-recent-colors', JSON.stringify(next))
      return next
    })
  }

  function doAlign(mode: 'left' | 'center' | 'right' | 'justify') {
    editRef.current?.focus()
    document.execCommand('justify' + mode[0].toUpperCase() + mode.slice(1))
    onInput()
  }

  function doBlockStyle(s: string) {
    editRef.current?.focus()
    applyBlockStyle(editRef.current!, s as any)
    setStyleName(s)
    onInput()
  }

  // ---------- find & replace ----------
  const map = useMemo(() => buildOffsetMapFor(html), [html])
  function buildOffsetMapFor(h: string): OffsetMap {
    const d = document.createElement('div')
    d.innerHTML = h
    return buildOffsetMap(d as HTMLElement)
  }

  function getMatches(hay: string, needle: string): number[] {
    if (!needle) return []
    const out: number[] = []
    const h = caseSensitive ? hay : hay.toLowerCase()
    const n = caseSensitive ? needle : needle.toLowerCase()
    let i = h.indexOf(n)
    while (i !== -1) { out.push(i); i = h.indexOf(n, i + n.length) }
    return out
  }

  const matches = useMemo(() => getMatches(map.text, findText), [map, findText, caseSensitive])

  function openFind(withReplace: boolean) {
    setFindOpen(true)
    setShowReplace(withReplace)
    const sel = window.getSelection()
    if (sel && !sel.isCollapsed) setFindText(sel.toString())
    setTimeout(() => document.getElementById('find-input')?.focus(), 0)
  }

  function closeFind() {
    setFindOpen(false)
    setShowReplace(false)
    setFindText('')
    setFindIdx(0)
  }

  function focusMatch(idx: number) {
    if (matches.length === 0) return
    const wrapped = ((idx % matches.length) + matches.length) % matches.length
    setFindIdx(wrapped)
    const root = editRef.current
    if (!root) return
    const liveMap = buildOffsetMap(root)
    const r = rangeForOffset(root, liveMap, matches[wrapped], matches[wrapped] + findText.length)
    if (r) {
      const sel = window.getSelection()
      sel?.removeAllRanges()
      sel?.addRange(r)
      const el = (r.startContainer.parentElement || r.startContainer as HTMLElement)
      el?.scrollIntoView({ block: 'center' })
    }
  }

  function replaceCurrent() {
    if (matches.length === 0) return
    const root = editRef.current
    if (!root) return
    const idx = ((findIdx % matches.length) + matches.length) % matches.length
    const liveMap = buildOffsetMap(root)
    const r = rangeForOffset(root, liveMap, matches[idx], matches[idx] + findText.length)
    if (!r) return
    r.deleteContents()
    if (replaceText) r.insertNode(document.createTextNode(replaceText))
    placeCaretAtOffset(root, matches[idx] + replaceText.length)
    onInput()
    setTimeout(() => focusMatch(idx), 0)
  }

  async function replaceAll() {
    if (matches.length === 0) return
    flushSave()
    await api.createVersion(project.id, chapter.id, 'Before Replace All')
    setVersions(await api.listVersions(project.id, chapter.id))
    const root = editRef.current
    if (!root) return
    const liveMap = buildOffsetMap(root)
    // apply from the end so earlier offsets stay valid
    for (let i = matches.length - 1; i >= 0; i--) {
      const r = rangeForOffset(root, liveMap, matches[i], matches[i] + findText.length)
      if (!r) continue
      r.deleteContents()
      if (replaceText) r.insertNode(document.createTextNode(replaceText))
    }
    onInput()
    setFindIdx(0)
  }

  // ---------- keyboard ----------
  function onKeyDown(e: React.KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey
    const k = e.key.toLowerCase()
    if (e.key === 'Tab') {
      const inList = !!(window.getSelection()?.anchorNode as HTMLElement | null)?.parentElement?.closest('li')
      if (inList) { e.preventDefault(); document.execCommand(e.shiftKey ? 'outdent' : 'indent'); onInput() }
      return
    }
    if (!mod) return
    if (e.key === 'Enter') { e.preventDefault(); insertPageBreak(); return }
    if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') {
      e.preventDefault()
      const sel = window.getSelection()
      const rect = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).getBoundingClientRect() : editRef.current!.getBoundingClientRect()
      openContextMenu(rect.left + 8, rect.bottom + 6, false)
      return
    }
    if (k === 's' && !e.shiftKey) { e.preventDefault(); doSaveVersion() }
    else if (k === 'b') { e.preventDefault(); fmt('bold') }
    else if (k === 'i') { e.preventDefault(); fmt('italic') }
    else if (k === 'u' && !e.shiftKey) { e.preventDefault(); fmt('underline') }
    else if (k === '=' ) { e.preventDefault(); fmt(e.shiftKey ? 'superscript' : 'subscript') }
    else if (k === 'k') { e.preventDefault(); insertLink() }
    else if (k === 'f') { e.preventDefault(); openFind(false) }
    else if (k === 'h') { e.preventDefault(); openFind(true) }
    else if (k === 'l') { e.preventDefault(); doAlign('left') }
    else if (k === 'e') { e.preventDefault(); doAlign('center') }
    else if (k === 'r' && !e.shiftKey) { e.preventDefault(); doAlign('right') }
    else if (k === 'j') { e.preventDefault(); doAlign('justify') }
    else if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo() }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo() }
  }

  // ---------- insert ----------
  function insertLink() {
    const sel = window.getSelection()
    const label = sel && !sel.isCollapsed ? sel.toString() : 'link text'
    setModal({
      title: 'Insert link', label: 'URL', value: 'https://',
      onOk: url => {
        setModal(null)
        if (!url.trim()) return
        insertHtmlAtCaret(editRef.current!, `<a href="${escapeHtml(url.trim())}">${escapeHtml(label)}</a>`)
        onInput()
      },
    })
  }

  function insertFootnote() {
    setModal({
      title: 'Insert footnote', label: 'Footnote text', value: '',
      onOk: t => {
        setModal(null)
        if (!t.trim()) return
        insertHtmlAtCaret(editRef.current!, `<sup class="fn" data-fn="${escapeHtml(t.trim())}">[0]</sup>`)
        const root = editRef.current
        if (root) renumberFootnotes(root)
        onInput()
      },
    })
  }

  function insertCaption(kind: 'figure' | 'table') {
    const root = editRef.current
    const n = root ? root.querySelectorAll(`.caption[data-kind="${kind}"]`).length + 1 : 1
    setModal({
      title: 'Insert caption', label: kind === 'figure' ? 'Figure description' : 'Table description', value: '',
      onOk: t => {
        setModal(null)
        if (!t.trim()) return
        const word = kind === 'figure' ? 'Figure' : 'Table'
        insertHtmlAtCaret(editRef.current!, `<div class="caption" data-kind="${kind}">${word} ${n}: ${escapeHtml(t.trim())}</div><p><br></p>`)
        onInput()
      },
    })
  }

  function insertTable(rows: number, cols: number) {
    insertHtmlAtCaret(editRef.current!, makeTable(rows, cols))
    onInput()
  }

  function insertPageBreak() {
    insertHtmlAtCaret(editRef.current!, '<div class="pagebreak"></div><p><br></p>')
    onInput()
  }

  function tableOp(op: 'addRow' | 'addCol' | 'delRow' | 'delCol') {
    const sel = window.getSelection()
    const cell = (sel?.anchorNode as HTMLElement | null)?.parentElement?.closest('td,th') as HTMLElement | null
    const tr = cell?.closest('tr') as HTMLTableRowElement | null
    const table = tr?.closest('table') as HTMLTableElement | null
    if (!cell || !tr || !table) { alert('Click inside a table cell first.'); return }
    if (op === 'addRow') {
      const clone = tr.cloneNode(true) as HTMLTableRowElement
      clone.querySelectorAll('td,th').forEach(c => { c.innerHTML = '<br>' })
      tr.after(clone)
    } else if (op === 'addCol') {
      table.querySelectorAll('tr').forEach(r => {
        const c = document.createElement(cell.tagName)
        c.setAttribute('style', 'border:1px solid #999; padding:4px 8px')
        c.innerHTML = '<br>'
        r.appendChild(c)
      })
    } else if (op === 'delRow') {
      if (table.rows.length <= 1) { table.remove() } else { tr.remove() }
    } else {
      const idx = (cell as HTMLTableCellElement).cellIndex
      if (Array.from(table.rows[0].cells).length <= 1) table.remove()
      else table.querySelectorAll('tr').forEach(r => { if (r.cells[idx]) r.cells[idx].remove() })
    }
    onInput()
  }

  function insertOrUpdateToc() {
    const root = editRef.current
    if (!root) return
    const tocHtml = buildTocHtml(root)
    const existing = root.querySelector('.toc')
    if (existing) existing.outerHTML = tocHtml
    else insertHtmlAtCaret(root, tocHtml)
    onInput()
  }

  // ---------- versions ----------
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
    if (fresh) {
      const loaded = mdToEditableHtml(fresh.content_md, glossary.map(g => g.term))
      prevChapterRef.current = { id: chapter.id, content: fresh.content_md }
      setEditorHtml(loaded)
      setHtml(loaded)
    }
    onChanged()
  }

  // ---------- comments & tracked changes ----------
  function getSelection(): { text: string } | null {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed) return null
    const root = editRef.current
    if (!root || !root.contains(sel.anchorNode)) return null
    return { text: sel.toString() }
  }

  async function addComment() {
    const sel = getSelection()
    const anchor = sel ? sel.text : ''
    setModal({
      title: anchor ? 'Comment on: "' + anchor.slice(0, 50) + (anchor.length > 50 ? '...' : '') + '"' : 'Add comment',
      label: 'Comment', value: '',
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
    // apply to the live document via find & replace
    const root = editRef.current
    if (root && t.old_text) {
      const liveMap = buildOffsetMap(root)
      let idx = liveMap.text.indexOf(t.old_text)
      if (idx >= 0) {
        const r = rangeForOffset(root, liveMap, idx, idx + t.old_text.length)
        if (r) {
          r.deleteContents()
          r.insertNode(document.createTextNode(t.new_text))
          onInput()
        }
      }
    }
    await api.setTrackedStatus(project.id, t.id, 'accepted', false)
    await loadMetaData(chapter.id)
    await loadVersions(chapter.id)
    onChanged()
  }

  async function rejectTracked(t: TrackedChange) {
    await api.setTrackedStatus(project.id, t.id, 'rejected', false)
    await loadMetaData(chapter.id)
  }

  // ---------- AI & proof (unchanged behavior) ----------
  async function askAi() {
    setAiMessage('Checking local AI...')
    const conn = await checkConnection()
    if (!conn.connected) { setAiMessage('Local AI not connected'); setAiSuggestions([]); return }
    const r = await suggestImprovements(htmlToText(latestHtml.current))
    setAiSuggestions(r.suggestions)
    setAiMessage(r.message || (r.suggestions.length ? '' : 'No suggestions.'))
  }

  function acceptAiSuggestion(s: Suggestion) {
    setAiSuggestions(list => list.map(x => x === s ? { ...x, accepted: true } : x))
  }

  function runProofCheck() {
    setProofIssues(proofCheck(htmlToText(latestHtml.current)))
  }

  // ---------- page settings ----------
  async function savePageSettings(next: PageSettings) {
    setSettings(next)
    setFontFamily(next.defaultFont)
    setFontSize(next.defaultSize)
    await api.updateProject(project.id, { page_settings: JSON.stringify(next) } as any)
    onChanged()
  }

  // ---------- derived ----------
  const words = useMemo(() => countHtmlWords(html), [html])
  const goal = project.word_goal || 50000
  const pct = Math.min(100, Math.round((words / goal) * 100))
  const statusLabel = saveState === 'saving' ? 'Saving...' : saveState === 'dirty' ? 'Unsaved changes' : savedAt ? 'Saved • ' + savedAt : 'Saved'
  const canUndo = historyTick >= 0 && pastRef.current.length > 0
  const canRedo = futureRef.current.length > 0
  const plainForDiff = useMemo(() => htmlToText(html), [html, diffFor])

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
      {showPageSetup && (
        <PageSetupModal settings={settings} onCancel={() => setShowPageSetup(false)} onOk={s => { setShowPageSetup(false); savePageSettings(s) }} />
      )}
      {showPrintPreview && (
        <PrintPreview projectId={project.id} html={html} settings={settings} chapterTitle={chapter.title} projectTitle={project.title} subtitle={project.subtitle || ''} author={project.author || ''}
          onClose={() => setShowPrintPreview(false)} />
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
        <select value={view} onChange={e => setView(e.target.value as any)} title="View mode">
          <option value="draft">Draft view</option>
          <option value="pages">Print layout</option>
        </select>
        <select value={zoom} onChange={e => setZoom(parseFloat(e.target.value))} title="Zoom">
          {[0.8, 1, 1.25, 1.5].map(z => <option key={z} value={z}>{Math.round(z * 100)}%</option>)}
        </select>
        <button className="mini" onClick={() => setShowPageSetup(true)} title="Page size, margins, orientation, columns, headers">Page Setup</button>
        <button className="mini" onClick={() => setShowPrintPreview(true)} title="Preview pages as exported">Print Preview</button>
        <button className="mini" onClick={onToggleFocus} title="Focus mode">{focusMode ? 'Show sidebar' : 'Focus'}</button>
      </div>

      <div className="toolbar">
        <div className="ribbon-tabs" onDoubleClick={() => setRibbonMinPersist(!ribbonMin)}>
          {RIBBON_TABS.map(t => (
            <button key={t.key} className={'ribbon-tab' + ((ribbonMin ? peekTab : ribbonTab) === t.key ? ' active' : '')} onClick={() => onRibbonTabClick(t.key)}>{t.label}</button>
          ))}
          <span className="ribbon-spacer" />
          <button className="mini ribbon-toggle" onClick={() => setRibbonMinPersist(!ribbonMin)} title="Minimise / expand ribbon (Ctrl+F1)">{ribbonMin ? '▼ Expand Ribbon' : '▲ Minimise Ribbon'}</button>
        </div>
        {visibleTab === 'home' && (
          <div className="ribbon-groups">
            <span className={'tb-group' + (collapsed.includes('undo') ? ' collapsed' : '')} title="Undo / Redo">
              <span className="grp-body">
                <button className="mini" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">↩</button>
                <button className="mini" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)">↪</button>
              </span>
              <button className="mini grp-toggle" onClick={() => toggleGroupCollapse('undo')} title="Collapse / expand group">{collapsed.includes('undo') ? '+' : '–'}</button>
            </span>
            <span className={'tb-group' + (collapsed.includes('clip') ? ' collapsed' : '')} title="Clipboard">
              <span className="grp-body">
                <button className="mini" onClick={doCut} title="Cut (Ctrl+X)">Cut</button>
                <button className="mini" onClick={doCopy} title="Copy (Ctrl+C)">Copy</button>
                <button className="mini" onClick={doPaste} title="Paste with formatting (Ctrl+V)">Paste</button>
                <button className="mini" onClick={doPastePlain} title="Paste as plain text (Ctrl+Shift+V)">Paste Text</button>
              </span>
              <button className="mini grp-toggle" onClick={() => toggleGroupCollapse('clip')} title="Collapse / expand group">{collapsed.includes('clip') ? '+' : '–'}</button>
            </span>
            <span className={'tb-group' + (collapsed.includes('tools') ? ' collapsed' : '')} title="Tools">
              <span className="grp-body">
                <button className="mini" onClick={() => openFind(false)} title="Find (Ctrl+F)">Find</button>
                <button className="mini" onClick={() => openFind(true)} title="Find & Replace (Ctrl+H)">Replace</button>
                <button className="mini" onClick={doSaveVersion} title="Save version (Ctrl+S)">Save Version</button>
                <button className="mini" onClick={() => setShowVersions(!showVersions)}>Versions ({versions.length})</button>
                <button className="mini" onClick={addComment}>Comment</button>
                <button className="mini" onClick={suggestEdit}>Suggest Edit</button>
                <button className="mini" onClick={runProofCheck}>Proof Check</button>
                <button className="mini" onClick={askAi} title="Local AI only — off by default">AI Ideas</button>
              </span>
              <button className="mini grp-toggle" onClick={() => toggleGroupCollapse('tools')} title="Collapse / expand group">{collapsed.includes('tools') ? '+' : '–'}</button>
            </span>
          </div>
        )}
        {visibleTab === 'font' && (
          <div className="ribbon-groups">
            <span className={'tb-group tb-font' + (collapsed.includes('font') ? ' collapsed' : '')} title="Font">
              <span className="grp-body">
                <select value={fontFamily} onChange={e => doFontFamily(e.target.value)} title="Font family">
                  {FONT_FAMILIES.map(f => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
                </select>
                <select value={fontSize} onChange={e => doFontSize(parseInt(e.target.value, 10))} title="Font size">
                  {!FONT_SIZES.includes(fontSize) && <option value={fontSize}>{fontSize}</option>}
                  {FONT_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <input
                  type="number" min={4} max={200} value={fontSize} style={{ width: 52 }}
                  title="Type a font size (4-200)"
                  onChange={e => { const v = parseInt(e.target.value, 10); if (v >= 4 && v <= 200) doFontSize(v) }}
                />
                <button className="mini" onClick={() => fmt('bold')} title="Bold (Ctrl+B)"><b>B</b></button>
                <button className="mini" onClick={() => fmt('italic')} title="Italic (Ctrl+I)"><i>I</i></button>
                <button className="mini" onClick={() => fmt('underline')} title="Underline (Ctrl+U)"><u>U</u></button>
                <button className="mini" onClick={() => fmt('strikeThrough')} title="Strikethrough"><s>S</s></button>
                <button className="mini" onClick={() => fmt('superscript')} title="Superscript (Ctrl+Shift+=)">x²</button>
                <button className="mini" onClick={() => fmt('subscript')} title="Subscript (Ctrl+=)">x₂</button>
                <span className="color-wrap">
                  <button className="mini color-btn" onClick={() => setColorMenu(colorMenu === 'font' ? null : 'font')} title="Font color">
                    <span className="color-chip" style={{ borderBottom: '3px solid #c00000' }}>A</span>
                  </button>
                  {colorMenu === 'font' && (
                    <ColorMenu colors={FONT_COLORS} recents={recentColors} onPick={doForeColor} onClose={() => setColorMenu(null)} allowNone={false} />
                  )}
                </span>
                <span className="color-wrap">
                  <button className="mini color-btn" onClick={() => setColorMenu(colorMenu === 'hilite' ? null : 'hilite')} title="Highlight color">
                    <span className="color-chip" style={{ background: '#ffff00' }}>ab</span>
                  </button>
                  {colorMenu === 'hilite' && (
                    <ColorMenu colors={HILITE_COLORS} recents={recentColors} onPick={doHiliteColor} onClose={() => setColorMenu(null)} allowNone={true} />
                  )}
                </span>
                <button className="mini" onClick={() => { editRef.current?.focus(); clearAllFormatting(editRef.current!); onInput() }} title="Clear all formatting">Clear</button>
              </span>
              <button className="mini grp-toggle" onClick={() => toggleGroupCollapse('font')} title="Collapse / expand group">{collapsed.includes('font') ? '+' : '–'}</button>
            </span>
          </div>
        )}
        {visibleTab === 'paragraph' && (
          <div className="ribbon-groups">
            <span className={'tb-group tb-para' + (collapsed.includes('para') ? ' collapsed' : '')} title="Paragraph">
              <span className="grp-body">
                <button className="mini" onClick={() => doAlign('left')} title="Align left (Ctrl+L)">⇤</button>
                <button className="mini" onClick={() => doAlign('center')} title="Center (Ctrl+E)">↔</button>
                <button className="mini" onClick={() => doAlign('right')} title="Align right (Ctrl+R)">⇥</button>
                <button className="mini" onClick={() => doAlign('justify')} title="Justify (Ctrl+J)">≡</button>
                <select defaultValue="" title="Line spacing" onChange={e => { if (e.target.value) { editRef.current?.focus(); setLineSpacing(selectedBlocks(editRef.current!), e.target.value); onInput(); e.currentTarget.value = '' } }}>
                  <option value="" disabled>Spacing</option>
                  {['1', '1.15', '1.5', '2'].map(v => <option key={v} value={v}>{v}</option>)}
                </select>
                <select defaultValue="" title="Paragraph spacing before/after" onChange={e => {
                  const v = e.target.value
                  if (!v) return
                  editRef.current?.focus()
                  const [b, a] = v.split('/')
                  setParagraphSpacing(selectedBlocks(editRef.current!), b ? b + 'pt' : '', a ? a + 'pt' : '')
                  onInput(); e.currentTarget.value = ''
                }}>
                  <option value="" disabled>Para space</option>
                  <option value="0/0">0 / 0 pt</option>
                  <option value="6/6">6 / 6 pt</option>
                  <option value="12/12">12 / 12 pt</option>
                  <option value="0/6">0 / 6 pt</option>
                  <option value="12/0">12 / 0 pt</option>
                </select>
                <button className="mini" onClick={() => { editRef.current?.focus(); changeIndent(selectedBlocks(editRef.current!), 1); onInput() }} title="Increase indent">⇥|</button>
                <button className="mini" onClick={() => { editRef.current?.focus(); changeIndent(selectedBlocks(editRef.current!), -1); onInput() }} title="Decrease indent">|⇤</button>
                <button className="mini" onClick={() => { editRef.current?.focus(); setFirstLineIndent(selectedBlocks(editRef.current!), true); onInput() }} title="First-line indent">F⇥</button>
              </span>
              <button className="mini grp-toggle" onClick={() => toggleGroupCollapse('para')} title="Collapse / expand group">{collapsed.includes('para') ? '+' : '–'}</button>
            </span>
          </div>
        )}
        {visibleTab === 'styles' && (
          <div className="ribbon-groups">
            <span className={'tb-group tb-styles' + (collapsed.includes('styles') ? ' collapsed' : '')} title="Styles">
              <span className="grp-body">
                <select value={styleName} onChange={e => doBlockStyle(e.target.value)} title="Paragraph styles">
                  {STYLE_LABELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <button className="mini" onClick={() => fmt('insertUnorderedList')} title="Bulleted list">•≡</button>
                <button className="mini" onClick={() => fmt('insertOrderedList')} title="Numbered list (Tab/Shift+Tab inside a list changes level)">1≡</button>
                <button className="mini" onClick={() => doBlockStyle('quote')} title="Quote block">❝</button>
                <button className="mini" onClick={() => doBlockStyle('code')} title="Code block">{'</>'}</button>
              </span>
              <button className="mini grp-toggle" onClick={() => toggleGroupCollapse('styles')} title="Collapse / expand group">{collapsed.includes('styles') ? '+' : '–'}</button>
            </span>
          </div>
        )}
        {visibleTab === 'insert' && (
          <div className="ribbon-groups">
            <span className={'tb-group tb-insert' + (collapsed.includes('insert') ? ' collapsed' : '')} title="Insert">
              <span className="grp-body">
                <button className="mini" onClick={insertLink} title="Link (Ctrl+K)">Link</button>
                <button className="mini" onClick={() => { editRef.current?.focus(); document.execCommand('insertHorizontalRule'); onInput() }} title="Horizontal line">—</button>
                <button className="mini" onClick={insertPageBreak} title="Page break (Ctrl+Enter)">P⇥</button>
                <select defaultValue="" title="Insert table" onChange={e => { const v = e.target.value; if (v) { insertTable(parseInt(v[0]), parseInt(v[2])); e.currentTarget.value = '' } }}>
                  <option value="" disabled>Table</option>
                  <option value="2x2">2×2</option>
                  <option value="3x3">3×3</option>
                  <option value="4x4">4×4</option>
                </select>
                <button className="mini" onClick={() => tableOp('addRow')} title="Add table row">+row</button>
                <button className="mini" onClick={() => tableOp('addCol')} title="Add table column">+col</button>
                <button className="mini" onClick={() => tableOp('delRow')} title="Delete table row">−row</button>
                <button className="mini" onClick={() => tableOp('delCol')} title="Delete table column">−col</button>
                <button className="mini" onClick={insertFootnote} title="Insert footnote">Fn</button>
                <button className="mini" onClick={() => insertCaption('figure')} title="Insert figure caption">CapF</button>
                <button className="mini" onClick={() => insertCaption('table')} title="Insert table caption">CapT</button>
                <button className="mini" onClick={insertOrUpdateToc} title="Insert / update table of contents from headings">TOC</button>
                <select defaultValue="" title="Image placeholder" onChange={e => {
                  if (!e.target.value) return
                  insertHtmlAtCaret(editRef.current!, `<div class="img-ph">[Image: ${escapeHtml(e.target.value)}]</div><p><br></p>`)
                  onInput(); e.currentTarget.value = ''
                }}>
                  <option value="" disabled>Image</option>
                  <option value="placeholder">Placeholder...</option>
                </select>
              </span>
              <button className="mini grp-toggle" onClick={() => toggleGroupCollapse('insert')} title="Collapse / expand group">{collapsed.includes('insert') ? '+' : '–'}</button>
            </span>
          </div>
        )}
        {visibleTab === 'page' && (
          <div className="ribbon-groups">
            <span className={'tb-group' + (collapsed.includes('page') ? ' collapsed' : '')} title="Page layout">
              <span className="grp-body">
                <button className="mini" onClick={() => setShowPageSetup(true)} title="Page size, margins, orientation, columns, headers">Page Setup</button>
                <button className="mini" onClick={() => setShowPrintPreview(true)} title="Preview pages as exported">Print Preview</button>
              </span>
              <button className="mini grp-toggle" onClick={() => toggleGroupCollapse('page')} title="Collapse / expand group">{collapsed.includes('page') ? '+' : '–'}</button>
            </span>
          </div>
        )}
        {visibleTab === 'view' && (
          <div className="ribbon-groups">
            <span className={'tb-group' + (collapsed.includes('view') ? ' collapsed' : '')} title="View">
              <span className="grp-body">
                <select value={zoom} onChange={e => setZoom(parseFloat(e.target.value))} title="Zoom">
                  {[0.8, 1, 1.25, 1.5].map(z => <option key={z} value={z}>{Math.round(z * 100)}%</option>)}
                </select>
                <button className={'mini' + (showMarks ? ' active' : '')} onClick={() => setShowMarks(!showMarks)} title="Show formatting marks (¶)">¶</button>
                <button className="mini" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Editor theme">{theme === 'dark' ? '☀' : '☾'}</button>
              </span>
              <button className="mini grp-toggle" onClick={() => toggleGroupCollapse('view')} title="Collapse / expand group">{collapsed.includes('view') ? '+' : '–'}</button>
            </span>
          </div>
        )}
      </div>

      {findOpen && (
        <div className="find-bar">
          <input
            id="find-input" type="text" value={findText}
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
              <input type="text" value={replaceText} onChange={e => setReplaceText(e.target.value)} placeholder="Replace with..."
                onKeyDown={e => { if (e.key === 'Escape') closeFind() }} />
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
          <button className="mini" onClick={acceptSuggestion}>Insert</button>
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
              {diffLines(htmlToText(diffFor.content_md), plainForDiff).map((l, i) => (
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

      {view === 'pages' && (
        <div className="pages-note">Print layout is a read-only preview of pages, headers and page numbers. Switch back to Draft view to edit.</div>
      )}
      <div className={'editor-stack theme-' + theme} style={{ zoom, display: view === 'pages' ? 'none' : undefined }} onMouseDown={() => setPeekTab(null)}>
        <div
          ref={editRef}
          className={'rich-editor' + (showMarks ? ' show-marks' : '')}
          contentEditable
          suppressContentEditableWarning
          onInput={onInput}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={flushSave}
          onContextMenu={e => { e.preventDefault(); openContextMenu(e.clientX, e.clientY, true) }}
          data-placeholder="Write here..."
        />
      </div>
      {miniBar && (
        <div
          className="mini-toolbar"
          style={{ left: miniBar.x, top: Math.max(8, miniBar.y - 46) }}
          onMouseDown={e => e.preventDefault()}
        >
          <button className="mini" onClick={() => fmt('bold')} title="Bold"><b>B</b></button>
          <button className="mini" onClick={() => fmt('italic')} title="Italic"><i>I</i></button>
          <button className="mini" onClick={() => fmt('underline')} title="Underline"><u>U</u></button>
          <select defaultValue="" title="Font size" onChange={e => { if (e.target.value) doFontSize(parseInt(e.target.value, 10)); e.currentTarget.value = '' }}>
            <option value="" disabled>Size</option>
            {FONT_SIZES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <span className="color-wrap">
            <button className="mini color-btn" onClick={() => setMiniColorMenu(miniColorMenu === 'font' ? null : 'font')} title="Font color"><span className="color-chip" style={{ borderBottom: '3px solid #c00000' }}>A</span></button>
            {miniColorMenu === 'font' && <ColorMenu colors={FONT_COLORS} recents={recentColors} onPick={doForeColor} onClose={() => setMiniColorMenu(null)} allowNone={false} />}
          </span>
          <span className="color-wrap">
            <button className="mini color-btn" onClick={() => setMiniColorMenu(miniColorMenu === 'hilite' ? null : 'hilite')} title="Highlight"><span className="color-chip" style={{ background: '#ffff00' }}>ab</span></button>
            {miniColorMenu === 'hilite' && <ColorMenu colors={HILITE_COLORS} recents={recentColors} onPick={doHiliteColor} onClose={() => setMiniColorMenu(null)} allowNone={true} />}
          </span>
          <button className="mini" onClick={() => doAlign('left')} title="Align left">⇤</button>
          <button className="mini" onClick={() => doAlign('center')} title="Center">↔</button>
          <button className="mini" onClick={() => doAlign('right')} title="Align right">⇥</button>
        </div>
      )}
      {ctxMenu && <ContextMenu x={ctxMenu.x} y={ctxMenu.y} items={ctxMenu.items} onClose={() => setCtxMenu(null)} />}
      {defineInfo && (
        <div className="define-popup" style={{ left: defineInfo.x, top: defineInfo.y }}>
          <div className="row-between"><b>{defineInfo.word}</b><button className="mini" onClick={() => setDefineInfo(null)}>✕</button></div>
          {defineInfo.defs.length === 0 && <div className="muted">No offline definition for this word.</div>}
          {defineInfo.defs.slice(0, 4).map((d, i) => (
            <div key={i} className="define-def"><small>{d.pos}</small> {d.def}</div>
          ))}
        </div>
      )}
      {paraDialog && (
        <div className="para-dialog" style={{ left: paraDialog.x, top: paraDialog.y }}>
          <div className="row-between"><b>Paragraph</b><button className="mini" onClick={() => setParaDialog(null)}>✕</button></div>
          <label>Alignment
            <select value={paraAlign} onChange={e => setParaAlign(e.target.value)}>
              <option value="">(keep)</option>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
              <option value="justify">Justify</option>
            </select>
          </label>
          <label>Line spacing
            <select value={paraLine} onChange={e => setParaLine(e.target.value)}>
              {['1', '1.15', '1.5', '2'].map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <label>Space before/after
            <select value={paraSpace} onChange={e => setParaSpace(e.target.value)}>
              <option value="0/0">0 / 0 pt</option>
              <option value="6/6">6 / 6 pt</option>
              <option value="12/12">12 / 12 pt</option>
              <option value="0/6">0 / 6 pt</option>
              <option value="12/0">12 / 0 pt</option>
            </select>
          </label>
          <div className="btn-row">
            <button className="mini" onClick={() => setParaIndent(paraIndent - 1)}>Less indent</button>
            <button className="mini" onClick={() => setParaIndent(paraIndent + 1)}>More indent</button>
            <label className="check-row"><input type="checkbox" checked={paraFirst} onChange={e => setParaFirst(e.target.checked)} />First-line</label>
          </div>
          <div className="btn-row">
            <button className="primary" onClick={applyParaDialog}>Apply</button>
            <button onClick={() => setParaDialog(null)}>Cancel</button>
          </div>
        </div>
      )}
      {raActive && (
        <div className="ra-bar">
          <button className="mini" onClick={togglePauseReading} title={raPaused ? 'Resume' : 'Pause'}>{raPaused ? '▶' : '❚❚'}</button>
          <button className="mini" onClick={stopReading} title="Stop">■</button>
          <span className="muted">{raIdx >= 0 ? `sentence ${raIdx + 1} of ${raSentsRef.current.length}` : ''}</span>
          <select value={raRate} onChange={e => setRaRate(parseFloat(e.target.value))} title="Speed">
            {[0.5, 1, 1.5, 2].map(r => <option key={r} value={r}>{r}x</option>)}
          </select>
          <select value={raVoice} onChange={e => setRaVoice(e.target.value)} title="Voice">
            <option value="">System default</option>
            {raVoices.map(v => <option key={v.uri} value={v.uri}>{v.name}</option>)}
          </select>
        </div>
      )}
      {view === 'pages' && <div className="pages-wrap" onContextMenu={e => e.preventDefault()}><PaginatedEditorView html={html} settings={settings} zoom={zoom} onSettingsChange={savePageSettings} /></div>}
    </div>
  )
}

function ColorMenu(props: { colors: string[]; recents: string[]; onPick: (c: string) => void; onClose: () => void; allowNone: boolean }) {
  const [hex, setHex] = useState('')
  const valid = /^#[0-9a-fA-F]{6}$/.test(hex)
  return (
    <div className="color-menu" onMouseLeave={props.onClose}>
      <div className="color-grid">
        {props.colors.map(c => (
          <button key={c} className="color-swatch" style={{ background: c }} title={c} onClick={() => props.onPick(c)} />
        ))}
        {props.allowNone && <button className="color-swatch none" title="No highlight" onClick={() => props.onPick('')}>✕</button>}
      </div>
      {props.recents.length > 0 && (
        <div className="color-grid recents">
          {props.recents.map(c => <button key={c} className="color-swatch" style={{ background: c }} title={'recent ' + c} onClick={() => props.onPick(c)} />)}
        </div>
      )}
      <div className="color-hex">
        <input value={hex} onChange={e => setHex(e.target.value)} placeholder="#1a2b3c" maxLength={7} />
        <button className="mini" disabled={!valid} onClick={() => props.onPick(hex)}>Set</button>
      </div>
    </div>
  )
}

// ---------- paginated print-layout view (used by the editor and print preview) ----------

export function PaginatedEditorView(props: {
  html: string
  settings: PageSettings
  zoom: number
  theme?: 'light' | 'dark'
  showMarks?: boolean
  fontFamily?: string
  fontSize?: number
  editable?: boolean
  onSettingsChange?: (s: PageSettings) => void
  contentRef?: (el: HTMLDivElement | null) => void
  editorEvents?: {
    onInput: () => void
    onKeyDown: (e: React.KeyboardEvent) => void
    onPaste: (e: React.ClipboardEvent) => void
    onBlur: () => void
  }
}) {
  const { html, settings, zoom } = props
  const PX_PER_IN = 96
  const [wIn, hIn] = pageDims(settings)
  function pageDims(s: PageSettings): [number, number] {
    const sizes: Record<string, [number, number]> = { A4: [8.27, 11.69], Letter: [8.5, 11], Legal: [8.5, 14], A5: [5.83, 8.27] }
    const [w, h] = s.pageSize === 'Custom' ? [s.customW, s.customH] : sizes[s.pageSize]
    return s.orientation === 'landscape' ? [Math.max(w, h), Math.min(w, h)] : [Math.min(w, h), Math.max(w, h)]
  }

  // ---- pagination: measure blocks, fill pages ----
  const pages = useMemo(() => paginate(html, settings), [html, settings, zoom])
  function paginate(h: string, s: PageSettings): string[][] {
    const contentW = (wIn - s.margins.left - s.margins.right) * PX_PER_IN
    const contentH = (hIn - s.margins.top - s.margins.bottom) * PX_PER_IN
    const colW = s.columns > 1 ? (contentW - (s.columns - 1) * 24) / s.columns : contentW
    // measure at column width
    const measure = document.createElement('div')
    measure.style.cssText = `position:absolute;visibility:hidden;left:-9999px;top:0;width:${colW}px;font-family:${s.defaultFont};font-size:${s.defaultSize}pt;line-height:1.5`
    document.body.appendChild(measure)
    const d = document.createElement('div')
    d.innerHTML = h || '<p><br></p>'
    // split top-level blocks
    const blocks: string[] = []
    for (const c of Array.from(d.children)) blocks.push((c as HTMLElement).outerHTML)
    if (!blocks.length) blocks.push('<p><br></p>')
    // split huge blocks (long paragraphs) by rendering and measuring? keep block-level
    const heights = blocks.map(b => {
      measure.innerHTML = b
      const el = measure.firstElementChild as HTMLElement
      return el ? el.getBoundingClientRect().height + 8 : 20
    })
    measure.remove()
    const capPerCol = contentH
    const pagesOut: string[][] = []
    let page: string[] = []
    let colHeights = new Array(s.columns).fill(0)
    const flush = () => { if (page.length) { pagesOut.push(page); page = []; colHeights = new Array(s.columns).fill(0) } }
    let col = 0
    blocks.forEach((b, i) => {
      const isBreak = /class="pagebreak"/.test(b)
      if (isBreak) { // close current page after this marker
        page.push(b)
        flush()
        return
      }
      const hpx = heights[i]
      if (colHeights[col] + hpx > capPerCol && col < s.columns - 1) col++
      if (colHeights[col] + hpx > capPerCol) { flush(); col = 0 }
      page.push(b)
      colHeights[col] += hpx
    })
    flush()
    return pagesOut.length ? pagesOut : [['<p><br></p>']]
  }

  const bgColor = settings.pageColor === 'cream' ? '#fdf6e3' : settings.pageColor === 'lightgrey' ? '#e8e8e8' : '#ffffff'
  const pageNumPos = settings.pageNumber

  function pageHeaderFooter(pageNum: number): { header: string; footer: string; num: string } {
    const isFirst = pageNum === 1 && settings.differentFirstPage
    const header = isFirst ? '' : settings.headerText
    const footer = isFirst ? '' : settings.footerText
    let num = ''
    if (!isFirst && pageNumPos !== 'none') num = String(pageNum)
    return { header, footer, num }
  }

  return (
    <div className="pages-view theme-light" style={{ zoom }}>
      {wIn > 0 && <Ruler widthIn={wIn} settings={settings} onSettingsChange={props.onSettingsChange} />}
      <div className="pages-scroll">
        {pages.map((blocks, pi) => {
          const { header, footer, num } = pageHeaderFooter(pi + 1)
          return (
            <div key={pi} className="paper" style={{ width: wIn * PX_PER_IN, minHeight: hIn * PX_PER_IN, background: bgColor }}>
              {!settings.differentFirstPage || pi > 0 ? (
                <div className="paper-header" style={{ top: (settings.headerDistance) * PX_PER_IN }}>
                  <span>{header}</span>
                  {pageNumPos.startsWith('top') && num && <span className={pageNumPos === 'top-right' ? 'right' : ''}>{num}</span>}
                </div>
              ) : <div className="paper-header" />}
              <div
                className={'paper-content cols-' + settings.columns + (props.showMarks ? ' show-marks' : '')}
                style={{ fontFamily: props.fontFamily || settings.defaultFont, fontSize: (props.fontSize || settings.defaultSize) + 'pt' }}
              >
                {blocks.map((b, bi) => <div key={bi} className="paper-block" dangerouslySetInnerHTML={{ __html: b }} />)}
              </div>
              <div className="paper-footer" style={{ bottom: (settings.footerDistance) * PX_PER_IN }}>
                <span>{footer}</span>
                {pageNumPos.startsWith('bottom') && num && <span className={pageNumPos === 'bottom-right' ? 'right' : ''}>{num}</span>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Ruler(props: { widthIn: number; settings: PageSettings; onSettingsChange?: (s: PageSettings) => void }) {
  const PX_PER_IN = 96
  const { settings } = props
  const w = props.widthIn * PX_PER_IN
  const leftPx = settings.margins.left * PX_PER_IN
  const rightPx = settings.margins.right * PX_PER_IN
  const drag = (side: 'left' | 'right') => (e: React.PointerEvent) => {
    e.preventDefault()
    const startX = e.clientX
    const startVal = side === 'left' ? settings.margins.left : settings.margins.right
    const move = (ev: PointerEvent) => {
      const deltaIn = (ev.clientX - startX) / PX_PER_IN * (side === 'left' ? 1 : -1)
      const val = Math.min(3, Math.max(0.25, Math.round((startVal + deltaIn) * 4) / 4))
      const next = { ...settings, margins: { ...settings.margins, [side]: val } }
      // live-update without saving; save on pointerup
      props.onSettingsChange?.(next)
    }
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  return (
    <div className="ruler" style={{ width: w }}>
      <div className="ruler-margin" style={{ width: leftPx }} onPointerDown={drag('left')} title="Drag to change left margin" />
      <div className="ruler-body">
        {Array.from({ length: Math.floor(props.widthIn) + 1 }).map((_, i) => (
          <span key={i} className="ruler-tick" style={{ left: i * PX_PER_IN }}>{i}</span>
        ))}
      </div>
      <div className="ruler-margin" style={{ width: rightPx }} onPointerDown={drag('right')} title="Drag to change right margin" />
    </div>
  )
}
