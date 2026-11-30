import { useEffect, useState, type FormEvent } from 'react'
import { Check, Package } from 'lucide-react'
import type { Service, ServicePackage } from '../lib/types'
import { formatEUR, formatPct } from '../lib/format'
import { packagePrice } from '../lib/pricing'
import { parseHundredths } from '../lib/milestones'
import { ServiceIcon } from '../lib/serviceIcons'
import { supabase } from '../lib/supabase'
import { Modal } from './Modal'
import { FieldError } from './Accordion'

interface Props {
  open: boolean
  /** Paquete a editar; null = nuevo */
  pack: ServicePackage | null
  services: Service[]
  onClose: () => void
  onSaved: () => Promise<void>
}

/** Crear o editar un paquete: nombre, 2 o más servicios y % de descuento sobre su suma */
export function PackageDialog({ open, pack, services, onClose, onSaved }: Props) {
  const [name, setName] = useState('')
  const [ids, setIds] = useState<string[]>([])
  const [discount, setDiscount] = useState('')
  const [showErrors, setShowErrors] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(pack?.name ?? '')
    setIds(pack?.package_services.map((x) => x.service_id) ?? [])
    setDiscount(pack && Number(pack.discount_pct) ? String(Number(pack.discount_pct)) : '')
    setShowErrors(false)
    setFormError(null)
  }, [open, pack])

  const selected = services.filter((s) => ids.includes(s.id))
  const price = packagePrice(selected.map((s) => Number(s.price)), discount)

  const discountH = discount.trim() ? parseHundredths(discount) : 0
  const errors = {
    name: !name.trim() ? 'Ponle un nombre al paquete.' : undefined,
    services: ids.length < 2 ? 'Elige al menos 2 servicios.' : undefined,
    discount: discountH === null ? 'Número no válido (máx. 2 decimales).'
      : discountH < 0 || discountH > 10000 ? 'Debe estar entre 0 y 100.' : undefined,
  }
  const err = (k: keyof typeof errors) => (showErrors ? errors[k] : undefined)

  const toggle = (id: string) => setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setShowErrors(true)
    if (errors.name || errors.services || errors.discount) return
    setSaving(true)
    setFormError(null)
    try {
      const values = { name: name.trim(), discount_pct: (discountH ?? 0) / 100 }
      let id = pack?.id
      if (id) {
        const { error } = await supabase.from('service_packages').update(values).eq('id', id)
        if (error) throw error
        const del = await supabase.from('package_services').delete().eq('package_id', id)
        if (del.error) throw del.error
      } else {
        const { data, error } = await supabase.from('service_packages').insert(values).select('id').single()
        if (error) throw error
        id = data.id as string
      }
      const { error } = await supabase.from('package_services').insert(ids.map((service_id) => ({ package_id: id, service_id })))
      if (error) throw error
      await onSaved()
      onClose()
    } catch (err) {
      const msg = (err as Error).message
      setFormError(/service_packages|package_services|schema cache/i.test(msg)
        ? `${msg}. Falta ejecutar supabase/migrations/009_service_packages.sql en Supabase.`
        : msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} title={pack ? 'Editar paquete' : 'Crear paquete'} onClose={onClose}>
      <form onSubmit={save} noValidate className="flex flex-col gap-5">
        <div>
          <label className="label" htmlFor="pk-name">Nombre del paquete</label>
          <input id="pk-name" className="input" placeholder="Ej.: Restaurante" value={name} autoComplete="off"
            aria-invalid={!!err('name')} aria-describedby={err('name') ? 'pk-name-err' : undefined}
            onChange={(e) => setName(e.target.value)} />
          <FieldError id="pk-name-err" message={err('name')} />
        </div>

        <fieldset>
          <legend className="label">Servicios incluidos <span className="font-mono">({ids.length})</span></legend>
          {services.length === 0 ? (
            <p className="text-sm text-muted">Primero crea algunos servicios.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {services.map((s) => {
                const on = ids.includes(s.id)
                return (
                  <li key={s.id}>
                    <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(s.id)}
                      className={`flex w-full items-center gap-3 rounded-control border px-3 py-2.5 text-left transition-colors ${
                        on ? 'border-violet/50 bg-violet/10' : 'border-white/10 hover:bg-white/[0.03]'}`}>
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors ${
                        on ? 'border-violet bg-violet text-white' : 'border-white/20'}`}>
                        {on && <Check size={13} strokeWidth={3} />}
                      </span>
                      <ServiceIcon name={s.icon} size={16} className="shrink-0 text-violet-soft" />
                      <span className="min-w-0 flex-1 truncate text-sm">{s.name}</span>
                      <span className="shrink-0 font-mono text-xs text-muted">{formatEUR(Number(s.price))}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <FieldError id="pk-services-err" message={err('services')} />
        </fieldset>

        <div className="sm:w-48">
          <label className="label" htmlFor="pk-discount">Descuento (%)</label>
          <input id="pk-discount" type="number" inputMode="decimal" min={0} max={100} step={0.01} className="input font-mono"
            placeholder="0" value={discount} aria-invalid={!!err('discount')}
            aria-describedby={err('discount') ? 'pk-discount-err' : undefined}
            onChange={(e) => setDiscount(e.target.value)} />
          <FieldError id="pk-discount-err" message={err('discount')} />
        </div>

        <dl className="flex flex-col gap-1.5 rounded-control border border-white/5 bg-obsidian p-4 text-sm" aria-live="polite">
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Suma de servicios</dt>
            <dd className="font-mono">{formatEUR(price.services)}</dd>
          </div>
          {price.discountPct > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Descuento {formatPct(price.discountPct)}</dt>
              <dd className="font-mono text-[#FCD34D]">− {formatEUR(price.discount)}</dd>
            </div>
          )}
          <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-white/10 pt-2.5">
            <dt className="flex items-center gap-1.5 font-medium"><Package size={15} className="text-violet-soft" /> Precio del paquete</dt>
            <dd className="font-mono text-base font-semibold text-violet-soft">{formatEUR(price.total)}</dd>
          </div>
        </dl>

        {formError && <p className="text-sm text-danger" role="alert">{formError}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost flex-1 sm:flex-none">Cancelar</button>
          <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={saving}>Guardar paquete</button>
        </div>
      </form>
    </Modal>
  )
}
