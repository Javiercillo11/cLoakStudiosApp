import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Folder, FolderInput, FolderOpen } from 'lucide-react'
import type { DocFolder } from '../lib/types'

interface Props {
  fileName: string
  current: string | null
  folders: DocFolder[]
  onMove: (folderId: string | null) => void
  className?: string
}

/**
 * Botón «Mover a…» de un fichero: lista la raíz de la sección y sus carpetas.
 * Menú en `position: fixed` para no quedar recortado por las tarjetas o el modal.
 */
export function MoveMenu({ fileName, current, folders, onMove, className = '' }: Props) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const options: { id: string | null; label: string }[] = [{ id: null, label: 'Raíz de la sección' }, ...folders.map((f) => ({ id: f.id, label: f.name }))]

  const place = () => {
    const r = triggerRef.current?.getBoundingClientRect()
    if (!r) return
    const h = menuRef.current?.offsetHeight ?? 160
    const w = menuRef.current?.offsetWidth ?? 220
    const below = r.bottom + 6 + h <= window.innerHeight
    setPos({ top: below ? r.bottom + 6 : Math.max(8, r.top - 6 - h), left: Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) })
  }
  useLayoutEffect(() => { if (open) place() }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!menuRef.current?.contains(t) && !triggerRef.current?.contains(t)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); triggerRef.current?.focus() }
    }
    const follow = () => place()
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', follow)
    window.addEventListener('scroll', follow, true)
    menuRef.current?.querySelector<HTMLButtonElement>('button[aria-checked="false"]')?.focus()
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', follow)
      window.removeEventListener('scroll', follow, true)
    }
  }, [open])

  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        className={`btn-icon ${className}`} aria-label={`Mover ${fileName} a otra carpeta`} title="Mover a…">
        <FolderInput size={16} />
      </button>
      {open && (
        <div ref={menuRef} role="menu" aria-label={`Mover ${fileName}`}
          style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
          className="fixed z-50 max-h-72 min-w-[13rem] max-w-[min(18rem,calc(100vw-1rem))] overflow-y-auto rounded-control border border-white/10 bg-carbon p-1 shadow-xl shadow-black/50">
          <p className="eyebrow px-2.5 pb-1 pt-1.5">Mover a</p>
          {options.map((o) => {
            const selected = o.id === current
            const Icon = o.id ? Folder : FolderOpen
            return (
              <button key={o.id ?? 'root'} type="button" role="menuitemradio" aria-checked={selected} disabled={selected}
                onClick={() => { setOpen(false); onMove(o.id) }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-sm text-muted transition-colors hover:bg-white/5 hover:text-ghost focus:bg-white/5 focus:text-ghost focus:outline-none disabled:cursor-default disabled:hover:bg-transparent sm:py-2">
                <Icon size={15} className="shrink-0 text-violet-soft" />
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {selected && <Check size={14} className="shrink-0 text-violet-soft" />}
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
