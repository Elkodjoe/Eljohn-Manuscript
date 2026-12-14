// Minimal Markdown -> HTML for the preview pane. No external deps, no network.
// Escapes HTML first, then applies inline/block rules.

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function inline(s: string): string {
  let out = esc(s)
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/\*(.+?)\*/g, '<em>$1</em>')
  out = out.replace(/`(.+?)`/g, '<code>$1</code>')
  out = out.replace(/\[(.+?)\]\(([^)\s]+)\)/g, '<a href="$2" title="external link">$1</a>')
  return out
}

export function mdToHtml(md: string, glossaryTerms: string[] = []): string {
  const lines = (md || '').split(/\r?\n/)
  const out: string[] = []
  let inList = false
  let inQuote = false
  const closeList = () => { if (inList) { out.push('</ul>'); inList = false } }
  const closeQuote = () => { if (inQuote) { out.push('</blockquote>'); inQuote = false } }

  for (const raw of lines) {
    const line = raw.trimEnd()
    const h = line.match(/^(#{1,3})\s+(.*)$/)
    const li = line.match(/^[-*]\s+(.*)$/)
    const q = line.match(/^>\s?(.*)$/)
    if (h) { closeList(); closeQuote(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); continue }
    if (li) { closeQuote(); if (!inList) { out.push('<ul>'); inList = true } out.push(`<li>${inline(li[1])}</li>`); continue }
    if (q) { closeList(); if (!inQuote) { out.push('<blockquote>'); inQuote = true } out.push(`<p>${inline(q[1])}</p>`); continue }
    closeList(); closeQuote()
    if (!line.trim()) { continue }
    out.push(`<p>${inline(line)}</p>`)
  }
  closeList(); closeQuote()
  let html = out.join('\n')

  // Highlight known glossary terms (whole words, not inside tags)
  if (glossaryTerms.length) {
    const pattern = new RegExp('\\b(' + glossaryTerms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'gi')
    html = html.replace(/>([^<]+)</g, (_m0, text: string) => '>' + text.replace(pattern, '<mark>$1</mark>') + '<')
  }
  return html
}
