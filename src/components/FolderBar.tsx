import { useState, type DragEvent, type FormEvent } from 'react'
import { Check, Folder, FolderOpen, FolderPlus, Pencil, Trash2, X } from 'lucide-react'
import type { DocFolder } from '../lib/types'
import { validateFolderName } from '../lib/attachments'

interface Props {
  folders: DocFolder[]
  /** Carpeta abierta (null = raíz) */
  current: string | null
  counts: Map<string | null, number>
  onOpen: (id: string | null) => void
  onCreate: (name: string) => Promise<void>
  onRename: (id: string, name: string) => Promise<void>
  onDelete: (f: DocFolder) => void
  /** Arrastrar un fichero sobre una carpeta (escritorio) */
  onDropFile: (attachmentId: string, folderId: string | null) => void
}

export const DRAG_TYPE = 'application/x-cloak-attachment'

/** Carpetas de una sección: raíz + carpetas, crear, renombrar y eliminar. */
export function FolderBar({ folders, current, counts, onOpen, onCreate, onRename, onDelete, onDropFile }: Props) {
  const [mode, setMode] = useState<null | 'create' | 'rename'>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dropTarget, setDropTarget] = useState<string | null | undefined>(undefined)
  const currentFolder = folders.find((f) => f.id === current) ?? null

  const start = (m: 'create' | 'rename') => { setMode(m); setName(m === 'rename' ? currentFolder?.name ?? '' : ''); setError(null) }
  const cancel = () => { setMode(null); setError(null) }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const err = validateFolderName(name, folders, mode === 'rename' ? current ?? undefined : undefined)
    if (err) return setError(err)
    setBusy(true)
    try {
      if (mode === 'rename' && current) await onRename(current, name)
      else await onCreate(name)
      setMode(null)
    } catch (err) {
      const msg = (err as Error).message
      setError(/doc_folders|schema cache/i.test(msg) ? 'Falta ejecutar la migración 010_doc_folders.sql en Supabase.' : msg)
    } finally {
      setBusy(false)
    }
  }

  const dropProps = (id: string | null) => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setDropTarget(id)
    },
    onDragLeave: () => setDropTarget(undefined),
    onDrop: (e: DragEvent) => {
      const att = e.dataTransfer.getData(DRAG_TYPE)
      setDropTarget(undefined)
      if (att) { e.preventDefault(); onDropFile(att, id) }
    },
  })

  const chip = (id: string | null, label: string) => {
    const active = current === id
    const Icon = id ? (active ? FolderOpen : Folder) : FolderOpen
    return (
      <button key={id ?? 'root'} type="button" onClick={() => onOpen(id)} aria-pressed={active} {...dropProps(id)}
        className={`flex min-h-9 max-w-[14rem] items-center gap-1.5 rounded-control border px-2.5 text-sm transition-colors ${
          dropTarget === id ? 'border-violet bg-violet/20 text-ghost'
            : active ? 'border-violet/50 bg-violet/10 text-ghost' : 'border-white/10 text-muted hover:bg-white/5 hover:text-ghost'}`}>
        <Icon size={15} className={`shrink-0 ${active || dropTarget === id ? 'text-violet-soft' : ''}`} />
        <span className="truncate">{label}</span>
        <span className="font-mono text-[11px] text-muted">{counts.get(id) ?? 0}</span>
      </button>
    )
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Carpetas">
        {chip(null, 'Raíz')}
        {folders.map((f) => chip(f.id, f.name))}
        {mode !== 'create' && (
          <button type="button" onClick={() => start('create')}
            className="flex min-h-9 items-center gap-1.5 rounded-control border border-dashed border-white/15 px-2.5 text-sm text-muted transition-colors hover:bg-white/5 hover:text-ghost">
            <FolderPlus size={15} /> Nueva carpeta
          </button>
        )}
      </div>

      {mode ? (
        <form onSubmit={submit} className="mt-3 flex flex-col gap-1" noValidate>
          <label htmlFor="folder-name" className="label">{mode === 'create' ? 'Nombre de la nueva carpeta' : 'Nuevo nombre'}</label>
          <div className="flex gap-2">
            <input id="folder-name" className="input" autoFocus value={name} maxLength={80} placeholder="Ej.: Facturas"
              aria-invalid={!!error} onChange={(e) => { setName(e.target.value); setError(null) }}
              onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel() } }} />
            <button type="submit" className="btn-primary shrink-0 px-3" disabled={busy} aria-label="Guardar carpeta"><Check size={16} /></button>
            <button type="button" onClick={cancel} className="btn-icon shrink-0" aria-label="Cancelar"><X size={16} /></button>
          </div>
          {error && <p className="text-xs text-danger" role="alert">{error}</p>}
        </form>
      ) : currentFolder && (
        <div className="mt-2 flex items-center gap-1 text-xs text-muted">
          <span className="min-w-0 truncate">Carpeta «{currentFolder.name}»</span>
          <button type="button" onClick={() => start('rename')} className="btn-icon h-8 w-8 sm:h-8 sm:w-8" aria-label={`Renombrar ${currentFolder.name}`} title="Renombrar"><Pencil size={14} /></button>
          <button type="button" onClick={() => onDelete(currentFolder)} className="btn-icon h-8 w-8 hover:text-danger sm:h-8 sm:w-8" aria-label={`Eliminar carpeta ${currentFolder.name}`} title="Eliminar carpeta"><Trash2 size={14} /></button>
        </div>
      )}
    </div>
  )
}
