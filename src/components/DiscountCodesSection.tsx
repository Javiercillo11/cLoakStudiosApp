import { useState, type FormEvent } from 'react'
import { Pencil, Plus, TicketPercent, Trash2 } from 'lucide-react'
import { useTable } from '../hooks/useTable'
import type { DiscountCode } from '../lib/types'
import { formatPct } from '../lib/format'
import { EMPTY_CODE, codeToDraft, codeToStored, validateCode, type DiscountCodeDraft } from '../lib/discountCodes'
import { ConfirmDialog } from './ConfirmDialog'
import { Modal } from './Modal'
import { StateMessage } from './StateMessage'

function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className="group inline-flex min-h-11 items-center gap-2.5 text-sm disabled:opacity-60">
      <span aria-hidden className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${on ? 'bg-violet' : 'bg-white/15 group-hover:bg-white/20'}`}>
        <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform duration-200 ${on ? 'translate-x-5' : ''}`} />
      </span>
      <span className={on ? 'text-ghost' : 'text-muted'}>{on ? 'Habilitado' : 'Deshabilitado'}</span>
    </button>
  )
}

/** Códigos sin fecha para publicar fuera de los anuncios (redes sociales…): valen mientras estén habilitados */
export function DiscountCodesSection() {
  const { rows, loading, error, insert, update, remove } = useTable<DiscountCode>('discount_codes')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<DiscountCode | null>(null)
  const [draft, setDraft] = useState<DiscountCodeDraft>(EMPTY_CODE)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [toggling, setToggling] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<DiscountCode | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const openForm = (c: DiscountCode | null) => {
    setEditing(c)
    setDraft(c ? codeToDraft(c) : EMPTY_CODE)
    setFormError(null)
    setOpen(true)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const bad = validateCode(draft, rows.filter((r) => r.id !== editing?.id))
    if (bad) return setFormError(bad)
    setSaving(true)
    try {
      if (editing) await update(editing.id, codeToStored(draft))
      else await insert(codeToStored(draft))
      setOpen(false)
    } catch (err) {
      setFormError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const run = async (fn: () => Promise<void>) => {
    try {
      await fn()
      setActionError(null)
    } catch (err) {
      setActionError((err as Error).message)
    }
  }
  const toggle = async (c: DiscountCode, enabled: boolean) => {
    setToggling(c.id)
    await run(() => update(c.id, { enabled }))
    setToggling(null)
  }
  const confirmDelete = async () => {
    if (toDelete) await run(() => remove(toDelete.id))
    setToDelete(null)
  }

  return (
    <section className="mt-10" aria-labelledby="codes-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="codes-title" className="flex items-center gap-2 text-lg font-semibold">
          <TicketPercent size={18} className="text-violet-soft" /> Códigos de descuento
          {rows.length > 0 && <span className="font-mono text-xs font-normal text-muted">{rows.length}</span>}
        </h2>
        <button type="button" onClick={() => openForm(null)} disabled={loading || !!error} className="btn-ghost border border-white/10">
          <Plus size={16} /> Nuevo código
        </button>
      </div>
      {actionError && <p className="mb-4 text-sm text-danger" role="alert">{actionError}</p>}
      {error ? (
        <StateMessage title="No se pudieron cargar los códigos" tone="error">
          {error}
          {/discount_codes|schema cache|does not exist/i.test(error) && (
            <p className="mt-2">Falta ejecutar la migración <code>supabase/migrations/019_discount_codes.sql</code> en Supabase.</p>
          )}
        </StateMessage>
      ) : loading ? (
        <StateMessage title="Cargando…" />
      ) : rows.length === 0 ? (
        <StateMessage title="Aún no hay códigos sueltos">
          Crea aquí los que publiques en redes sociales. No tienen fecha: valen mientras estén habilitados.
        </StateMessage>
      ) : (
        <ul className="card divide-y divide-white/5">
          {rows.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-4 px-4 py-2 sm:px-5">
              <p className="flex min-w-0 flex-1 basis-40 items-center gap-3 py-1.5">
                <span className={`font-mono font-medium [overflow-wrap:anywhere] ${c.enabled ? '' : 'text-muted'}`}>{c.code}</span>
                <span className={`shrink-0 font-mono text-sm ${c.enabled ? 'text-violet-soft' : 'text-muted'}`}>−{formatPct(Number(c.discount_pct))}</span>
              </p>
              <div className="flex flex-1 items-center justify-between gap-2 sm:flex-none">
                <Switch on={c.enabled} label={`Código ${c.code}`} disabled={toggling === c.id} onChange={(on) => toggle(c, on)} />
                <span className="flex gap-1">
                  <button type="button" onClick={() => openForm(c)} className="btn-icon" aria-label={`Editar ${c.code}`}><Pencil size={16} /></button>
                  <button type="button" onClick={() => setToDelete(c)} className="btn-icon hover:text-danger" aria-label={`Eliminar ${c.code}`}><Trash2 size={16} /></button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={open} size="sm" title={editing ? 'Editar código' : 'Nuevo código'} onClose={() => setOpen(false)}>
        <form onSubmit={save} noValidate>
          <div className="mb-3 grid grid-cols-[1fr_7rem] gap-4">
            <div className="min-w-0">
              <label className="label" htmlFor="d-code">Código de descuento</label>
              <input id="d-code" className="input font-mono uppercase placeholder:normal-case" maxLength={40} placeholder="INSTA10"
                autoCapitalize="characters" autoComplete="off" spellCheck={false} value={draft.code}
                onChange={(e) => setDraft({ ...draft, code: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="d-discount">Descuento (%)</label>
              <input id="d-discount" className="input font-mono" inputMode="decimal" placeholder="10" value={draft.discount}
                onChange={(e) => setDraft({ ...draft, discount: e.target.value })} />
            </div>
          </div>
          <Switch on={draft.enabled} label="Código habilitado" onChange={(enabled) => setDraft({ ...draft, enabled })} />
          {formError && <p className="mt-3 text-sm text-danger" role="alert">{formError}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-ghost flex-1 sm:flex-none">Cancelar</button>
            <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={saving}>Guardar</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={!!toDelete} title="Eliminar código"
        message={`¿Eliminar "${toDelete?.code}"? Dejará de aplicarse en las solicitudes nuevas; las ya recibidas conservan su descuento.`}
        onCancel={() => setToDelete(null)} onConfirm={confirmDelete} />
    </section>
  )
}
