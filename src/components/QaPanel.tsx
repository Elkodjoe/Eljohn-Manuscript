import { useEffect, useState } from 'react'
import type { QaReport, BackupInfo, BackupValidation } from '../types'
import { api } from '../lib/db'

type Props = {
  projectId: string
  onChanged: () => void
  onJumpToChapter: (id: string) => void
}

export default function QaPanel({ projectId, onChanged, onJumpToChapter }: Props) {
  const [report, setReport] = useState<QaReport | null>(null)
  const [busy, setBusy] = useState('')
  const [validateResult, setValidateResult] = useState<{ file: string; result: BackupValidation } | null>(null)

  async function refresh() {
    setReport(await api.qaReport(projectId))
  }
  useEffect(() => { refresh().catch(e => console.error(e)) }, [projectId])

  if (!report) return <div className="panel"><h2>Quality</h2><p className="muted">Computing report...</p></div>

  const scoreColor = report.readinessScore >= 80 ? '#2e7d32' : report.readinessScore >= 50 ? '#b26a00' : '#c62828'

  async function validate(b: BackupInfo) {
    setBusy(b.path)
    try {
      setValidateResult({ file: b.file, result: await api.validateBackup(b.path) })
    } finally { setBusy('') }
  }

  return (
    <div className="panel">
      <h2>Quality</h2>

      <div className="qa-score-row">
        <div className="qa-score" style={{ borderColor: scoreColor, color: scoreColor }}>
          {report.readinessScore}<small>/100</small>
        </div>
        <div>
          <b>Publication readiness</b>
          <div className="muted">
            {report.totalWords.toLocaleString()} words · {report.chapterCount} chapters ·
            ~{report.readingMinutes} min read · reading level {report.readingLevel} (Flesch-Kincaid grade)
          </div>
        </div>
      </div>

      <h3>Readiness checks</h3>
      {report.readinessChecks.map(c => (
        <div key={c.label} className="file-row">
          <span>{c.pass ? '✓' : '✗'} {c.label}</span>
        </div>
      ))}

      <h3>Chapter counts</h3>
      <div className="muted">
        {Object.entries(report.statusCounts).map(([s, n]) => `${s}: ${n}`).join(' · ') || 'no chapters'}
        {report.frontMatterCount > 0 && ` · front matter: ${report.frontMatterCount}`}
        {report.appendixCount > 0 && ` · appendices: ${report.appendixCount}`}
      </div>
      {report.perChapter.length > 0 && (
        <div className="qa-chapters">
          {report.perChapter.map(c => (
            <div key={c.id} className="file-row">
              <span className="clickable" onClick={() => onJumpToChapter(c.id)}>{c.title}</span>
              <small>{c.words.toLocaleString()}w · {c.readingMinutes} min · {c.status}</small>
            </div>
          ))}
        </div>
      )}

      <h3>Duplicate chapters</h3>
      {report.duplicates.length === 0
        ? <div className="muted">No byte-identical chapters detected.</div>
        : report.duplicates.map(d => (
          <div key={d.hash} className="note">
            <p><b>Duplicate group {d.hash}</b> — {d.chapters.length} chapters share identical text:</p>
            {d.chapters.map(c => (
              <div key={c.id} className="file-row">
                <span className="clickable" onClick={() => onJumpToChapter(c.id)}>{c.title}</span>
              </div>
            ))}
          </div>
        ))}

      <h3>Repeated phrases (4-word, 3+ occurrences)</h3>
      {report.repeatedPhrases.length === 0
        ? <div className="muted">No over-repeated phrases detected.</div>
        : (
          <div className="tags">
            {report.repeatedPhrases.map(r => (
              <span key={r.phrase} className="tagchip" title={r.count + ' occurrences'}>{r.phrase} ×{r.count}</span>
            ))}
          </div>
        )}

      <h3>Open items</h3>
      <div className="file-row"><span>Unresolved comments</span><small>{report.unresolvedComments}</small></div>

      <h3>Preservation — backup integrity</h3>
      <button disabled={busy !== ''} onClick={refresh}>Recompute report</button>
      <p className="muted">Snapshots made in this version embed a SHA-256 manifest. Older snapshots report "no manifest" honestly.</p>
      {validateResult && (
        <div className={'note ' + (validateResult.result.ok ? '' : 'warn')}>
          <p><b>{validateResult.file}</b> — {validateResult.result.hasManifest
            ? (validateResult.result.ok
              ? `integrity OK (${validateResult.result.checked} file(s) verified)`
              : `FAILED: ${validateResult.result.errors.join('; ')}`)
            : 'no manifest (backup made before v0.4.0) — cannot verify checksums'}</p>
        </div>
      )}
      <ValidateBackups busy={busy} onValidate={validate} />
      <p className="muted" style={{ marginTop: 8 }}>
        Every restore re-checks checksums automatically and refuses altered archives.
      </p>
      <button className="mini" onClick={() => { refresh(); onChanged() }}>Refresh</button>
    </div>
  )
}

function ValidateBackups({ busy, onValidate }: { busy: string; onValidate: (b: BackupInfo) => void }) {
  const [backups, setBackups] = useState<BackupInfo[]>([])
  useEffect(() => { api.listBackups().then(setBackups) }, [])
  return (
    <div>
      {backups.slice(0, 5).map(b => (
        <div key={b.path} className="file-row">
          <span>{b.file}</span>
          <button className="mini" disabled={busy !== ''} onClick={() => onValidate(b)}>
            {busy === b.path ? 'Checking...' : 'Verify checksums'}
          </button>
        </div>
      ))}
    </div>
  )
}
