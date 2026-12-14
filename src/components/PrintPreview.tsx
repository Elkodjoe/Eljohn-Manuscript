import { useEffect, useRef, useState } from 'react'
import type { PageSettings } from '../lib/rich'
import { PaginatedEditorView } from './Editor'
import { api } from '../lib/db'

type Props = {
  projectId: string
  html: string
  settings: PageSettings
  chapterTitle: string
  projectTitle: string
  subtitle: string
  author: string
  onClose: () => void
}

/**
 * Print Preview: renders the chapter as paginated pages (same paginator the
 * editor uses) with a page count, and can export a PDF through the Chromium
 * print engine that produces the final PDF file.
 */
export default function PrintPreview(props: Props) {
  const { html, settings, chapterTitle, projectTitle, subtitle, author, projectId } = props
  const bodyRef = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(0)

  useEffect(() => {
    const t = setTimeout(() => {
      const n = bodyRef.current?.querySelectorAll('.paper').length || 0
      setCount(n)
    }, 120)
    return () => clearTimeout(t)
  }, [html, settings])

  async function exportPdf() {
    try {
      const target = await api.exportPdf(projectId, true)
      if (target) alert('PDF exported: ' + target)
    } catch (err) {
      alert('PDF export failed: ' + (err as Error).message)
    }
  }

  return (
    <div className="modal-overlay" onClick={props.onClose}>
      <div className="modal print-preview" onClick={e => e.stopPropagation()}>
        <div className="pp-head">
          <h3>Print Preview — {chapterTitle}</h3>
          <span className="muted">{projectTitle}{subtitle ? ' — ' + subtitle : ''}{author ? ' — ' + author : ''}</span>
          <span className="muted pp-count">{count} {count === 1 ? 'page' : 'pages'}</span>
          <span>
            <button className="mini" onClick={exportPdf}>Export PDF</button>
            <button className="mini" onClick={props.onClose}>Close</button>
          </span>
        </div>
        <div className="pp-body" ref={bodyRef}>
          <PaginatedEditorView html={html} settings={settings} zoom={0.9} />
        </div>
      </div>
    </div>
  )
}
