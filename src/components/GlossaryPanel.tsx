import { useState } from 'react'
import type { GlossaryTerm } from '../types'
import { api } from '../lib/db'

type Props = {
  projectId: string
  terms: GlossaryTerm[]
  onChanged: () => void
}

export default function GlossaryPanel({ projectId, terms, onChanged }: Props) {
  const [term, setTerm] = useState('')
  const [definition, setDefinition] = useState('')

  async function add() {
    if (!term.trim()) return
    await api.addGlossary(projectId, term.trim(), definition.trim())
    setTerm(''); setDefinition('')
    onChanged()
  }

  return (
    <div className="panel">
      <h2>Glossary</h2>
      <p className="muted">Terms appear highlighted in Preview and autocomplete while you type.</p>
      <div className="form-grid">
        <label>Term<input value={term} onChange={e => setTerm(e.target.value)} /></label>
        <label>Definition<input value={definition} onChange={e => setDefinition(e.target.value)} /></label>
        <button className="primary" onClick={add}>Add term</button>
      </div>
      {terms.map(t => (
        <div key={t.id} className="note">
          <div className="row-between">
            <b>{t.term}</b>
            <button className="mini" onClick={() => api.deleteGlossary(projectId, t.id).then(onChanged)}>✕</button>
          </div>
          {t.definition && <p>{t.definition}</p>}
        </div>
      ))}
      {terms.length === 0 && <div className="muted">No terms yet.</div>}
    </div>
  )
}
