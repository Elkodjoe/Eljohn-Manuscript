import { useEffect, useRef, useState } from 'react'

export type ModalField = { key: string; label: string; value?: string; placeholder?: string }

type Props = {
  title: string
  fields: ModalField[]
  okLabel?: string
  onCancel: () => void
  onOk: (values: Record<string, string>) => void
}

export default function Modal({ title, fields, okLabel = 'OK', onCancel, onOk }: Props) {
  const [values, setValues] = useState<Record<string, string>>(
    () => Object.fromEntries(fields.map(f => [f.key, f.value || '']))
  )
  const okRef = useRef<HTMLButtonElement>(null)

  useEffect(() => { okRef.current?.focus() }, [])

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') onCancel()
    if (e.key === 'Enter') { e.preventDefault(); onOk(values) }
  }

  return (
    <div className="modal-backdrop" onKeyDown={onKeyDown}>
      <div className="modal">
        <h3>{title}</h3>
        {fields.map((f, i) => (
          <label key={f.key} className="modal-field">
            {f.label}
            <input
              autoFocus={i === 0}
              value={values[f.key] || ''}
              placeholder={f.placeholder}
              onChange={e => setValues({ ...values, [f.key]: e.target.value })}
            />
          </label>
        ))}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
          <button onClick={onCancel}>Cancel</button>
          <button ref={okRef} className="primary" onClick={() => onOk(values)}>{okLabel}</button>
        </div>
      </div>
    </div>
  )
}
