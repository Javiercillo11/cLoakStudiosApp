import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import type { KanbanColumn } from '../lib/types'
import { Modal } from './Modal'
import { Dropdown } from './Dropdown'

interface Props {
  /** null = columna nueva */
  column: KanbanColumn | null
  /** Columnas del tablero, ya ordenadas */
  columns: KanbanColumn[]
  /** `index`: posición de la columna en el tablero, desde 0 */
  onSave: (name: string, index: number) => Promise<void>
  onDelete: () => void
  onClose: () => void
}

/** Crear una columna, o cambiar su nombre y su sitio. Se monta al abrirse. */
export function ColumnDialog({ column, columns, onSave, onDelete, onClose }: Props) {
  const [name, setName] = useState(column?.name ?? '')
  const [index, setIndex] = useState(column ? columns.findIndex((c) => c.id === column.id) : columns.length)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const others = columns.filter((c) => c.id !== column?.id)
  const positions = [
    { value: '0', label: 'La primera' },
    ...others.map((c, i) => ({ value: String(i + 1), label: `Después de «${c.name}»` })),
  ]

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Escribe un nombre para la columna.')
    setSaving(true)
    setError(null)
    try {
      await onSave(name.trim(), index)
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <Modal open size="sm" title={column ? 'Editar columna' : 'Nueva columna'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label className="label" htmlFor="c-name">Nombre</label>
        <input id="c-name" className="input" maxLength={60} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        {others.length > 0 && (
          <>
            <label id="c-pos-label" className="label mt-4" htmlFor="c-pos">Posición</label>
            <Dropdown id="c-pos" labelId="c-pos-label" searchable={false} options={positions} value={String(index)}
              onChange={(v) => setIndex(Number(v))} />
          </>
        )}
        {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
        <div className="mt-6 flex items-center gap-2">
          {column && (
            <button type="button" onClick={onDelete} className="btn-icon -ml-2 hover:text-danger" aria-label="Eliminar columna" title="Eliminar columna">
              <Trash2 size={18} />
            </button>
          )}
          <button type="button" onClick={onClose} className="btn-ghost ml-auto">Cancelar</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Guardando…' : column ? 'Guardar' : 'Crear columna'}</button>
        </div>
      </form>
    </Modal>
  )
}
