import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export type MenuItem = {
  label?: string
  hint?: string
  disabled?: boolean
  separator?: boolean
  header?: boolean
  swatch?: string
  onClick?: () => void
  submenu?: MenuItem[]
}

export function ContextMenu(props: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  return <MenuList x={props.x} y={props.y} items={props.items} onClose={props.onClose} depth={0} />
}

function MenuList(props: { x: number; y: number; items: MenuItem[]; onClose: () => void; depth: number }) {
  const { x, y, items, onClose, depth } = props
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: x, top: y })
  const [openSub, setOpenSub] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    let left = x
    let top = y
    if (left + r.width > window.innerWidth - 8) left = Math.max(8, (depth === 0 ? window.innerWidth - r.width - 8 : x - r.width - (el.parentElement?.getBoundingClientRect().width || 0)))
    if (top + r.height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - r.height - 8)
    setPos({ left, top })
  }, [x, y, depth])

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
    }
    window.addEventListener('mousedown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('mousedown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [onClose])

  return (
    <div ref={ref} className="ctx-menu" style={{ left: pos.left, top: pos.top, zIndex: 1000 + depth }} role="menu">
      {items.map((it, i) => {
        if (it.separator) return <div key={i} className="ctx-sep" />
        if (it.header) return <div key={i} className="ctx-header">{it.label}</div>
        const hasSub = it.submenu && it.submenu.length > 0
        return (
          <div
            key={i}
            className={'ctx-item' + (it.disabled ? ' disabled' : '') + (openSub === i ? ' open' : '')}
            onMouseEnter={() => setOpenSub(hasSub ? i : null)}
            onClick={e => {
              e.stopPropagation()
              if (it.disabled) return
              if (hasSub) { setOpenSub(i); return }
              it.onClick?.()
              onClose()
            }}
          >
            <span className="ctx-label">{it.swatch && <span className="ctx-swatch" style={{ background: it.swatch }} />}{it.label}</span>
            {it.hint && <span className="ctx-hint">{it.hint}</span>}
            {hasSub && <span className="ctx-arrow">›</span>}
            {hasSub && openSub === i && (
              <MenuList
                x={(ref.current?.getBoundingClientRect().width || 180) - 4}
                y={0}
                items={it.submenu!}
                onClose={onClose}
                depth={depth + 1}
              />
            )}
          </div>
        )
      })}
    </div>
  )
}
