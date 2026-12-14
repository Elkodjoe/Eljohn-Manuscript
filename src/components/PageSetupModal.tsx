import { useState } from 'react'
import type { PageSettings } from '../lib/rich'
import { PAGE_SIZES_IN } from '../lib/rich'

type Props = {
  settings: PageSettings
  onOk: (s: PageSettings) => void
  onCancel: () => void
}

const MARGIN_PRESETS: Record<string, { top: number; bottom: number; left: number; right: number }> = {
  Narrow: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 },
  Normal: { top: 1, bottom: 1, left: 1, right: 1 },
  Moderate: { top: 0.75, bottom: 0.75, left: 1, right: 1 },
  Wide: { top: 1, bottom: 1, left: 2, right: 2 },
}

export default function PageSetupModal({ settings, onOk, onCancel }: Props) {
  const [s, setS] = useState<PageSettings>({ ...settings, margins: { ...settings.margins } })
  const up = (patch: Partial<PageSettings>) => setS(prev => ({ ...prev, ...patch }))

  const marginPresetName = () => {
    for (const [name, m] of Object.entries(MARGIN_PRESETS)) {
      if (m.top === s.margins.top && m.bottom === s.margins.bottom && m.left === s.margins.left && m.right === s.margins.right) return name
    }
    return 'Custom'
  }

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal page-setup" onClick={e => e.stopPropagation()}>
        <h3>Page Setup — {s.pageSize === 'Custom' ? 'Custom' : s.pageSize} {s.orientation}</h3>

        <div className="ps-row">
          <label>Page size</label>
          <select
            value={s.pageSize}
            onChange={e => {
              const ps = e.target.value as PageSettings['pageSize']
              const dims = PAGE_SIZES_IN[ps]
              up(ps === 'Custom' ? { pageSize: ps } : { pageSize: ps, customW: dims[0], customH: dims[1] })
            }}
          >
            {Object.keys(PAGE_SIZES_IN).map(k => <option key={k} value={k}>{k}</option>)}
            <option value="Custom">Custom</option>
          </select>
          {s.pageSize === 'Custom' && (
            <span className="ps-custom">
              W <input type="number" step="0.1" min="2" max="30" value={s.customW} onChange={e => up({ customW: parseFloat(e.target.value) || 8.5 })} /> in
              H <input type="number" step="0.1" min="2" max="40" value={s.customH} onChange={e => up({ customH: parseFloat(e.target.value) || 11 })} /> in
            </span>
          )}
          <select value={s.orientation} onChange={e => up({ orientation: e.target.value as any })}>
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </div>

        <div className="ps-row">
          <label>Margins</label>
          <select
            value={marginPresetName()}
            onChange={e => { const m = MARGIN_PRESETS[e.target.value]; if (m) up({ margins: { ...m } }) }}
          >
            {Object.keys(MARGIN_PRESETS).map(k => <option key={k} value={k}>{k}</option>)}
            <option value="Custom">Custom</option>
          </select>
          <span className="ps-custom">
            T <input type="number" step="0.25" min="0.25" max="3" value={s.margins.top} onChange={e => up({ margins: { ...s.margins, top: parseFloat(e.target.value) || 1 } })} />
            B <input type="number" step="0.25" min="0.25" max="3" value={s.margins.bottom} onChange={e => up({ margins: { ...s.margins, bottom: parseFloat(e.target.value) || 1 } })} />
            L <input type="number" step="0.25" min="0.25" max="3" value={s.margins.left} onChange={e => up({ margins: { ...s.margins, left: parseFloat(e.target.value) || 1 } })} />
            R <input type="number" step="0.25" min="0.25" max="3" value={s.margins.right} onChange={e => up({ margins: { ...s.margins, right: parseFloat(e.target.value) || 1 } })} /> in
          </span>
        </div>

        <div className="ps-row">
          <label>Columns</label>
          <select value={s.columns} onChange={e => up({ columns: parseInt(e.target.value, 10) as any })}>
            <option value="1">1</option>
            <option value="2">2</option>
            <option value="3">3</option>
          </select>
          <label className="ps-check">
            <input type="checkbox" checked={s.lineNumbers} onChange={e => up({ lineNumbers: e.target.checked })} />
            Line numbers (DOCX export)
          </label>
        </div>

        <div className="ps-row">
          <label>Header</label>
          <input type="text" value={s.headerText} placeholder="Header text (left)" onChange={e => up({ headerText: e.target.value })} />
          <label className="ps-check">
            <input type="checkbox" checked={s.differentFirstPage} onChange={e => up({ differentFirstPage: e.target.checked })} />
            Different first page
          </label>
        </div>
        <div className="ps-row">
          <label>Footer</label>
          <input type="text" value={s.footerText} placeholder="Footer text (left)" onChange={e => up({ footerText: e.target.value })} />
        </div>

        <div className="ps-row">
          <label>Page number</label>
          <select value={s.pageNumber} onChange={e => up({ pageNumber: e.target.value as any })}>
            <option value="none">None</option>
            <option value="top-center">Top center</option>
            <option value="top-right">Top right</option>
            <option value="bottom-center">Bottom center</option>
            <option value="bottom-right">Bottom right</option>
          </select>
          <label>Header dist</label>
          <input type="number" step="0.1" min="0.2" max="2" value={s.headerDistance} onChange={e => up({ headerDistance: parseFloat(e.target.value) || 0.5 })} /> in
          <label>Footer dist</label>
          <input type="number" step="0.1" min="0.2" max="2" value={s.footerDistance} onChange={e => up({ footerDistance: parseFloat(e.target.value) || 0.5 })} /> in
        </div>

        <div className="ps-row">
          <label>Page color (editor)</label>
          <select value={s.pageColor} onChange={e => up({ pageColor: e.target.value as any })}>
            <option value="white">White</option>
            <option value="cream">Cream</option>
            <option value="lightgrey">Light grey</option>
          </select>
          <label className="ps-check">
            <input type="checkbox" checked={s.exportBackground} onChange={e => up({ exportBackground: e.target.checked })} />
            Export page background
          </label>
        </div>

        <div className="ps-row">
          <label>Default font</label>
          <select value={s.defaultFont} onChange={e => up({ defaultFont: e.target.value })}>
            {['Georgia', 'Times New Roman', 'Garamond', 'Arial', 'Calibri', 'Verdana', 'Courier New', 'Comic Sans MS'].map(f => <option key={f} value={f}>{f}</option>)}
          </select>
          <label>Size</label>
          <input type="number" min="8" max="24" value={s.defaultSize} onChange={e => up({ defaultSize: parseInt(e.target.value, 10) || 12 })} /> pt
        </div>

        <div className="modal-actions">
          <button className="mini" onClick={onCancel}>Cancel</button>
          <button className="mini primary" onClick={() => onOk(s)}>Save page setup</button>
        </div>
      </div>
    </div>
  )
}
