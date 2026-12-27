import { useState, type FormEvent } from 'react'
import { Boxes, Pencil, Plus, Trash2 } from 'lucide-react'
import { useTable } from '../hooks/useTable'
import type { Material } from '../lib/types'
import { formatEUR } from '../lib/format'
import { parseHundredths } from '../lib/milestones'
import { DEFAULT_SERVICE_ICON, ServiceIcon } from '../lib/serviceIcons'
import { ConfirmDialog } from './ConfirmDialog'
import { IconPicker } from './IconPicker'
import { Modal } from './Modal'
import { StateMessage } from './StateMessage'

type Draft = { name: string; description: string; price: string; icon: string }
const EMPTY: Draft = { name: '', description: '', price: '', icon: DEFAULT_SERVICE_ICON }

/** Catálogo de material adicional (QR, NFC, tarjetas de negocio…) con su precio por unidad */
export function MaterialsSection() {
  const { rows, loading, error, insert, update, remove } = useTable<Material>('materials')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Material | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState<Material | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const openForm = (m: Material | null) => {
    setEditing(m)
    setDraft(m ? { name: m.name, description: m.description, price: Number(m.price) ? String(Number(m.price)).replace('.', ',') : '', icon: m.icon || DEFAULT_SERVICE_ICON } : EMPTY)
    setFormError(null)
    setOpen(true)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!draft.name.trim()) return setFormError('El nombre es obligatorio.')
    const cents = draft.price.trim() ? parseHundredths(draft.price) : 0
    if (cents === null || cents < 0 || cents > 9_999_999_999) return setFormError('El precio debe ser un número positivo (máx. 2 decimales).')
    setSaving(true)
    try {
      const values = { name: draft.name.trim(), description: draft.description.trim(), price: cents / 100, icon: draft.icon }
      if (editing) await update(editing.id, values)
      else await insert(values)
      setOpen(false)
    } catch (err) {
      const msg = (err as Error).message
      setFormError(/'price'|materials\.price|schema cache/i.test(msg) ? 'Falta ejecutar la migración supabase/migrations/017_material_price.sql en Supabase.' : msg)
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    try {
      await remove(toDelete.id)
      setDeleteError(null)
    } catch (err) {
      setDeleteError((err as Error).message)
    }
    setToDelete(null)
  }

  return (
    <section className="mt-10" aria-labelledby="materials-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="materials-title" className="flex items-center gap-2 text-lg font-semibold">
          <Boxes size={18} className="text-violet-soft" /> Material adicional
          {rows.length > 0 && <span className="font-mono text-xs font-normal text-muted">{rows.length}</span>}
        </h2>
        <button type="button" onClick={() => openForm(null)} disabled={loading || !!error} className="btn-ghost border border-white/10">
          <Plus size={16} /> Nuevo material
        </button>
      </div>
      {deleteError && <p className="mb-4 text-sm text-danger" role="alert">{deleteError}</p>}
      {error ? (
        <StateMessage title="No se pudo cargar el material" tone="error">
          {error}
          {/materials|schema cache|does not exist/i.test(error) && (
            <p className="mt-2">Falta ejecutar la migración <code>supabase/migrations/015_expenses_materials.sql</code> en Supabase.</p>
          )}
        </StateMessage>
      ) : loading ? (
        <StateMessage title="Cargando…" />
      ) : rows.length === 0 ? (
        <StateMessage title="Aún no hay material adicional">
          Añade códigos QR, etiquetas NFC, tarjetas de negocio… para asignarlos con su cantidad a los proyectos.
        </StateMessage>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {rows.map((m) => (
            <article key={m.id} className="card flex flex-col p-4 transition-colors hover:border-violet/30 sm:p-5">
              <div className="mb-3 flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-control bg-violet/15 text-violet-soft">
                  <ServiceIcon name={m.icon} size={20} />
                </span>
                <h3 className="min-w-0 break-words text-lg font-semibold">{m.name}</h3>
              </div>
              <span className="shrink-0 font-mono text-sm text-violet-soft">{formatEUR(Number(m.price ?? 0))}<span className="text-muted">/ud.</span></span>
              </div>
              <p className="flex-1 whitespace-pre-line text-sm text-muted [overflow-wrap:anywhere]">{m.description || '—'}</p>
              <div className="mt-4 flex justify-end gap-1 border-t border-white/5 pt-2">
                <button type="button" onClick={() => openForm(m)} className="btn-icon" aria-label={`Editar ${m.name}`}><Pencil size={16} /></button>
                <button type="button" onClick={() => setToDelete(m)} className="btn-icon hover:text-danger" aria-label={`Eliminar ${m.name}`}><Trash2 size={16} /></button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={open} size="sm" title={editing ? 'Editar material' : 'Nuevo material'} onClose={() => setOpen(false)}>
        <form onSubmit={save} noValidate>
          <label className="label" htmlFor="m-name">Nombre</label>
          <div className="mb-4 flex gap-2">
            <IconPicker value={draft.icon} onChange={(icon) => setDraft({ ...draft, icon })} />
            <input id="m-name" className="input" maxLength={120} value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <label className="label" htmlFor="m-desc">Descripción</label>
          <textarea id="m-desc" rows={4} className="input mb-4 resize-y" value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          <label className="label" htmlFor="m-price">Precio por unidad (€)</label>
          <input id="m-price" inputMode="decimal" className="input mb-5 font-mono" value={draft.price} placeholder="0,00"
            onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
          {formError && <p className="mb-4 text-sm text-danger" role="alert">{formError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-ghost flex-1 sm:flex-none">Cancelar</button>
            <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={saving}>Guardar</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={!!toDelete} title="Eliminar material"
        message={`¿Eliminar "${toDelete?.name}"? Se quitará también de los proyectos que lo usen.`}
        onCancel={() => setToDelete(null)} onConfirm={confirmDelete} />
    </section>
  )
}
