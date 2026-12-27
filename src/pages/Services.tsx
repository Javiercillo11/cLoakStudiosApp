import { useMemo, useState, type FormEvent } from 'react'
import { Package, Pencil, Plus, Tag, Trash2 } from 'lucide-react'
import { useTable } from '../hooks/useTable'
import type { Service, ServicePackage } from '../lib/types'
import { formatEUR, formatPct } from '../lib/format'
import { packagePrice } from '../lib/pricing'
import { MaterialsSection } from '../components/MaterialsSection'
import { PackageDialog } from '../components/PackageDialog'
import { ServiceChip } from '../components/ProjectDetail'
import { DEFAULT_SERVICE_ICON, ServiceIcon } from '../lib/serviceIcons'
import { IconPicker } from '../components/IconPicker'
import { ProjectsHeader } from '../components/ProjectsTabs'
import { Modal } from '../components/Modal'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { StateMessage } from '../components/StateMessage'

type Draft = { name: string; description: string; price: string; icon: string }
const EMPTY: Draft = { name: '', description: '', price: '', icon: DEFAULT_SERVICE_ICON }

export function Services() {
  const { rows, loading, error, insert, update, remove } = useTable<Service>('services')
  const [editing, setEditing] = useState<Service | null>(null)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [toDelete, setToDelete] = useState<Service | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const packages = useTable<ServicePackage>('service_packages', '*, package_services(service_id)')
  const serviceById = useMemo(() => new Map(rows.map((s) => [s.id, s])), [rows])
  const [packOpen, setPackOpen] = useState(false)
  const [editingPack, setEditingPack] = useState<ServicePackage | null>(null)
  const [packToDelete, setPackToDelete] = useState<ServicePackage | null>(null)
  const openPack = (p: ServicePackage | null) => { setEditingPack(p); setPackOpen(true) }

  const openNew = () => { setEditing(null); setDraft(EMPTY); setFormError(null); setOpen(true) }
  const openEdit = (s: Service) => {
    setEditing(s)
    setDraft({ name: s.name, description: s.description, price: String(s.price), icon: s.icon || DEFAULT_SERVICE_ICON })
    setFormError(null)
    setOpen(true)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const price = Number(draft.price.replace(',', '.'))
    if (!draft.name.trim()) return setFormError('El nombre es obligatorio.')
    if (Number.isNaN(price) || price < 0) return setFormError('El precio debe ser un número positivo.')
    setSaving(true)
    try {
      const values = { name: draft.name.trim(), description: draft.description.trim(), price, icon: draft.icon }
      if (editing) await update(editing.id, values)
      else await insert(values)
      setOpen(false)
    } catch (err) {
      setFormError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <ProjectsHeader eyebrow="Catálogo" title="Servicios" />

      <section aria-labelledby="services-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="services-title" className="flex items-center gap-2 text-lg font-semibold">
          <Tag size={18} className="text-violet-soft" /> Servicios
          {rows.length > 0 && <span className="font-mono text-xs font-normal text-muted">{rows.length}</span>}
        </h2>
        <button type="button" onClick={openNew} disabled={loading || !!error} className="btn-ghost border border-white/10">
          <Plus size={16} /> Nuevo servicio
        </button>
      </div>
      {error ? (
        <StateMessage title="No se pudieron cargar los servicios" tone="error">{error}</StateMessage>
      ) : loading ? (
        <StateMessage title="Cargando…" />
      ) : rows.length === 0 ? (
        <StateMessage title="Aún no hay servicios">Añade el primero para poder asignarlo a tus proyectos.</StateMessage>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {rows.map((s) => (
            <article key={s.id} className="card group flex flex-col p-4 sm:p-5 transition-colors hover:border-violet/30">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-control bg-violet/15 text-violet-soft">
                    <ServiceIcon name={s.icon} size={20} />
                  </span>
                  <h3 className="min-w-0 break-words text-lg font-semibold">{s.name}</h3>
                </div>
                <span className="shrink-0 font-mono text-sm text-violet-soft">{formatEUR(Number(s.price))}</span>
              </div>
              <p className="flex-1 whitespace-pre-line text-sm text-muted [overflow-wrap:anywhere]">{s.description || '—'}</p>
              <div className="mt-4 flex justify-end gap-1 border-t border-white/5 pt-2">
                <button onClick={() => openEdit(s)} className="btn-icon" aria-label={`Editar ${s.name}`}><Pencil size={16} /></button>
                <button onClick={() => setToDelete(s)} className="btn-icon hover:text-danger" aria-label={`Eliminar ${s.name}`}><Trash2 size={16} /></button>
              </div>
            </article>
          ))}
        </div>
      )}
      </section>

      {!loading && !error && (
        <section className="mt-10" aria-labelledby="packages-title">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="packages-title" className="flex items-center gap-2 text-lg font-semibold">
              <Package size={18} className="text-violet-soft" /> Paquetes
              {packages.rows.length > 0 && <span className="font-mono text-xs font-normal text-muted">{packages.rows.length}</span>}
            </h2>
            <button type="button" onClick={() => openPack(null)} className="btn-ghost border border-white/10"
              disabled={rows.length < 2 || packages.loading || !!packages.error} title={rows.length < 2 ? 'Necesitas al menos 2 servicios' : undefined}>
              <Plus size={16} /> Nuevo paquete
            </button>
          </div>
          {packages.error ? (
            <StateMessage title="No se pudieron cargar los paquetes" tone="error">
              {packages.error}
              {/service_packages|schema cache|does not exist/i.test(packages.error) && (
                <p className="mt-2">Falta ejecutar la migración <code>supabase/migrations/009_service_packages.sql</code> en Supabase.</p>
              )}
            </StateMessage>
          ) : packages.loading ? (
            <StateMessage title="Cargando…" />
          ) : packages.rows.length === 0 ? (
            <StateMessage title="Aún no hay paquetes">
              Agrupa 2 o más servicios con un descuento usando «Nuevo paquete».
            </StateMessage>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {packages.rows.map((pk) => {
                const items = pk.package_services.map((x) => serviceById.get(x.service_id)).filter((s): s is Service => !!s)
                const price = packagePrice(items.map((s) => Number(s.price)), Number(pk.discount_pct))
                return (
                  <article key={pk.id} className="card flex flex-col p-4 transition-colors hover:border-violet/30 sm:p-5">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-control bg-violet/15 text-violet-soft">
                          <Package size={20} />
                        </span>
                        <h3 className="min-w-0 break-words text-lg font-semibold">{pk.name}</h3>
                      </div>
                      <span className="shrink-0 text-right">
                        <span className="block font-mono text-sm text-violet-soft">{formatEUR(price.total)}</span>
                        {price.discountPct > 0 && (
                          <span className="block font-mono text-xs text-muted line-through">{formatEUR(price.services)}</span>
                        )}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-wrap content-start gap-1">
                      {items.map((s) => <ServiceChip key={s.id} service={s} />)}
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/5 pt-2">
                      <span className="text-xs text-muted">
                        {price.discountPct > 0 ? <>Descuento <span className="font-mono text-[#FCD34D]">{formatPct(price.discountPct)}</span></> : 'Sin descuento'}
                      </span>
                      <span className="flex gap-1">
                        <button onClick={() => openPack(pk)} className="btn-icon" aria-label={`Editar ${pk.name}`}><Pencil size={16} /></button>
                        <button onClick={() => setPackToDelete(pk)} className="btn-icon hover:text-danger" aria-label={`Eliminar ${pk.name}`}><Trash2 size={16} /></button>
                      </span>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      <MaterialsSection />

      <PackageDialog open={packOpen} pack={editingPack} services={rows} onClose={() => setPackOpen(false)} onSaved={packages.reload} />

      <ConfirmDialog open={!!packToDelete} title="Eliminar paquete"
        message={`¿Eliminar el paquete "${packToDelete?.name}"? Los servicios no se borran.`}
        onCancel={() => setPackToDelete(null)}
        onConfirm={async () => { if (packToDelete) await packages.remove(packToDelete.id); setPackToDelete(null) }} />

      <Modal open={open} title={editing ? 'Editar servicio' : 'Nuevo servicio'} onClose={() => setOpen(false)}>
        <form onSubmit={save} noValidate>
          <label className="label" htmlFor="s-name">Nombre</label>
          <div className="mb-4 flex gap-2">
            <IconPicker value={draft.icon} onChange={(icon) => setDraft({ ...draft, icon })} />
            <input id="s-name" className="input" value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <label className="label" htmlFor="s-desc">Descripción</label>
          <textarea id="s-desc" rows={4} className="input mb-4 resize-y" value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
          <label className="label" htmlFor="s-price">Precio (€)</label>
          <input id="s-price" inputMode="decimal" className="input mb-5 font-mono" value={draft.price} placeholder="0,00"
            onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
          {formError && <p className="mb-4 text-sm text-danger" role="alert">{formError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-ghost flex-1 sm:flex-none">Cancelar</button>
            <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={saving}>Guardar</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={!!toDelete} title="Eliminar servicio"
        message={`¿Eliminar "${toDelete?.name}"? Se quitará también de los proyectos que lo usen.`}
        onCancel={() => setToDelete(null)}
        onConfirm={async () => { if (toDelete) await remove(toDelete.id); setToDelete(null); await packages.reload() }} />
    </>
  )
}
