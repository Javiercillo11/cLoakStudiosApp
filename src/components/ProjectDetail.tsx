import { useState, type ReactNode } from 'react'
import { Briefcase, CheckCircle2, Package, ChevronRight, Circle, ExternalLink, FileSignature, Github, MapPin, Paperclip, Phone, Receipt, StickyNote, UserRound } from 'lucide-react'
import { PAYMENT_METHOD_LABEL, type Material, type Note, type PaymentMilestone, type Project, type ProjectStatus, type Service, type ServicePackage } from '../lib/types'
import { paymentSummary } from '../lib/milestones'
import { materialsSum } from '../lib/materials'
import { itemsSum, priceBreakdown } from '../lib/pricing'
import { formatDate, formatEUR, formatPct } from '../lib/format'
import { ServiceIcon } from '../lib/serviceIcons'
import { StatusMenu } from './StatusMenu'
import { NoteCard } from './NoteCard'
import { NoteDialog } from './NoteDialog'
import { NOTE_COLORS } from '../lib/noteColors'
import { PaymentSummary } from './PaymentSummary'
import { AttachmentsPanel } from './AttachmentsPanel'
import { PaymentMethodIcon } from './PaymentMethodIcon'
import { STATUS_STYLE } from './StatusBadge'
import { displayUrl } from '../lib/links'

function Block({ id, title, icon, children, extra }: { id: string; title: string; icon: ReactNode; children: ReactNode; extra?: ReactNode }) {
  return (
    <section className="border-t border-white/5 pt-5" aria-labelledby={id}>
      <h3 id={id} className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <span className="text-violet-soft">{icon}</span> {title}
        {!!extra && <span className="font-mono text-xs font-normal text-muted">{extra}</span>}
      </h3>
      {children}
    </section>
  )
}

const dash = (v?: string | null) => (v && v.trim() ? v : '—')

/** Mismo cohete que el estado «Desplegado» */
function StatusRocket() {
  const Icon = STATUS_STYLE.desplegado.icon
  return <Icon size={16} className={STATUS_STYLE.desplegado.text} />
}

export function ServiceChip({ service }: { service?: Service }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-white/5 px-2 py-0.5 text-xs text-ghost/90">
      <ServiceIcon name={service?.icon} size={12} className="text-violet-soft" />
      {service?.name ?? '…'}
    </span>
  )
}

export function PackageChip({ pack }: { pack?: ServicePackage }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-violet/10 px-2 py-0.5 text-xs text-ghost/90">
      <Package size={12} className="text-violet-soft" />
      {pack?.name ?? '…'}
    </span>
  )
}

/** Chips de lo contratado: paquetes primero, luego servicios sueltos */
export function ProjectItems({ project: p, serviceById, packageById }: {
  project: Project; serviceById: Map<string, Service>; packageById: Map<string, ServicePackage>
}) {
  return (
    <>
      {(p.project_packages ?? []).map(({ package_id }) => <PackageChip key={package_id} pack={packageById.get(package_id)} />)}
      {p.project_services.map(({ service_id }) => <ServiceChip key={service_id} service={serviceById.get(service_id)} />)}
    </>
  )
}

/** ¿Tiene algún servicio o paquete? */
export const hasItems = (p: Project) => p.project_services.length > 0 || (p.project_packages ?? []).length > 0

interface Props {
  project: Project
  serviceById: Map<string, Service>
  packageById: Map<string, ServicePackage>
  materialById: Map<string, Material>
  notes: Note[]
  notesError: string | null
  onStatusChange: (status: ProjectStatus) => void
  /** Si se pasa (proyecto "Nuevo"), el badge de estado abre el popup de aceptar/rechazar */
  onDecide?: () => void
  onTogglePaid: (milestones: PaymentMilestone[]) => Promise<void>
  onNoteSave: (id: string, values: Partial<Note>) => Promise<void>
  onNoteDelete: (n: Note) => void
}

/** Enlace externo del proyecto (repo o producción) */
function ProjectLink({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  if (!href.trim()) {
    return (
      <span className="flex items-center gap-2.5 text-sm text-muted">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-control bg-white/5">{icon}</span>
        <span><span className="block text-xs">{label}</span>—</span>
      </span>
    )
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title={href}
      className="group flex min-w-0 items-center gap-2.5 rounded-control text-sm transition-colors hover:text-violet-soft">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-control bg-white/5 transition-colors group-hover:bg-violet/15">{icon}</span>
      <span className="min-w-0">
        <span className="block text-xs text-muted">{label}</span>
        <span className="flex items-center gap-1"><span className="truncate">{displayUrl(href)}</span>
          <ExternalLink size={12} className="shrink-0 text-muted" aria-hidden /></span>
      </span>
    </a>
  )
}

export function ProjectDetail({ project: p, serviceById, packageById, materialById, notes, notesError, onStatusChange, onDecide, onTogglePaid, onNoteSave, onNoteDelete }: Props) {
  const milestones = p.payment_milestones ?? []
  /** Nota abierta en grande (móvil) */
  const [openNoteId, setOpenNoteId] = useState<string | null>(null)
  const openNote = notes.find((n) => n.id === openNoteId) ?? null
  const extras = p.extra_charges ?? []
  const servicesSum = itemsSum(p.project_services.map((x) => x.service_id), (p.project_packages ?? []).map((x) => x.package_id), serviceById, packageById)
  const price = priceBreakdown(servicesSum, extras, Number(p.discount_pct ?? 0), materialsSum(p.project_materials ?? [], materialById))
  const summary = paymentSummary(Number(p.total_price), milestones)
  const location = [p.postal_code, p.city].filter((x) => x?.trim()).join(' ')
  const fullPlace = [location, p.province].filter((x) => x?.trim()).join(', ')

  const togglePaid = (m: PaymentMilestone) =>
    onTogglePaid(milestones.map((x) => (x.id === m.id
      ? { ...x, paid: !x.paid, paidAt: !x.paid ? new Date().toISOString() : null }
      : x)))

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="pd-general">
        <h3 id="pd-general" className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <span className="text-violet-soft"><UserRound size={16} /></span> Información general
        </h3>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <dt className="eyebrow mb-1">Cliente</dt>
            <dd className="text-sm [overflow-wrap:anywhere]">{p.client_name}</dd>
          </div>
          <div>
            <dt className="eyebrow mb-1.5">Estado</dt>
            <dd><StatusMenu value={p.status} label={`Estado de ${p.business_name?.trim() || p.client_name}`} onChange={onStatusChange} onTriggerClick={onDecide} /></dd>
          </div>
          <div>
            <dt className="eyebrow mb-1">Alta</dt>
            <dd className="font-mono text-sm text-muted">{formatDate(p.created_at)}</dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="eyebrow mb-1">Teléfono</dt>
            <dd className="text-sm">
              {p.phone?.trim() ? (
                <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 hover:text-violet-soft">
                  <Phone size={13} className="text-muted" /> {p.phone}
                </a>
              ) : '—'}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="eyebrow mb-1">Dirección</dt>
            <dd className="flex gap-1.5 text-sm leading-relaxed">
              {p.address?.trim() || fullPlace ? (
                <>
                  <MapPin size={14} className="mt-1 shrink-0 text-muted" />
                  <span className="[overflow-wrap:anywhere]">
                    {p.address?.trim() && <span className="block">{p.address}</span>}
                    {fullPlace && <span className="block text-muted">{fullPlace}</span>}
                  </span>
                </>
              ) : '—'}
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-1"><dt className="eyebrow mb-1">Provincia</dt><dd className="text-sm">{dash(p.province)}</dd></div>
          <div><dt className="eyebrow mb-1">Ciudad</dt><dd className="text-sm">{dash(p.city)}</dd></div>
          <div><dt className="eyebrow mb-1">C. postal</dt><dd className="font-mono text-sm">{dash(p.postal_code)}</dd></div>
          <div className="col-span-2 sm:col-span-3">
            <dt className="eyebrow mb-2">Enlaces</dt>
            <dd className="grid gap-3 sm:grid-cols-2">
              <ProjectLink href={p.repo_url ?? ''} label="Repositorio de GitHub" icon={<Github size={16} />} />
              <ProjectLink href={p.prod_url ?? ''} label="Web en producción"
                icon={<StatusRocket />} />
            </dd>
          </div>
        </dl>
      </section>

      <Block id="pd-business" title="Negocio" icon={<Briefcase size={16} />}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-3">
            <dt className="eyebrow mb-1.5">Servicios</dt>
            <dd className="flex flex-wrap gap-1">
              {!hasItems(p) && <span className="text-sm text-muted">—</span>}
              <ProjectItems project={p} serviceById={serviceById} packageById={packageById} />
            </dd>
          </div>
          {(p.project_materials ?? []).length > 0 && (
            <div className="col-span-2 sm:col-span-3">
              <dt className="eyebrow mb-1.5">Material adicional</dt>
              <dd className="flex flex-wrap gap-1">
                {(p.project_materials ?? []).map(({ material_id, quantity }) => (
                  <span key={material_id} className="inline-flex items-center gap-1.5 rounded-md bg-white/5 px-2 py-0.5 text-xs text-ghost/90">
                    <ServiceIcon name={materialById.get(material_id)?.icon} size={12} className="text-violet-soft" />
                    {materialById.get(material_id)?.name ?? '…'} <span className="font-mono text-muted">× {quantity}</span>
                  </span>
                ))}
              </dd>
            </div>
          )}
          <div className="col-span-2 sm:col-span-3">
            <dt className="eyebrow mb-1">Descripción</dt>
            <dd className="whitespace-pre-line text-sm leading-relaxed text-ghost/90 [overflow-wrap:anywhere]">{dash(p.description)}</dd>
          </div>
        </dl>

        <dl className="mt-4 flex flex-col gap-1.5 rounded-control border border-white/5 bg-obsidian p-4 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Suma de servicios</dt>
            <dd className="font-mono">{formatEUR(price.services)}</dd>
          </div>
          {price.materials > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Material adicional</dt>
              <dd className="font-mono">+ {formatEUR(price.materials)}</dd>
            </div>
          )}
          {extras.map((x) => (
            <div key={x.id} className="flex justify-between gap-3">
              <dt className="min-w-0 truncate text-muted">{x.description}</dt>
              <dd className="shrink-0 font-mono">+ {formatEUR(Number(x.amount))}</dd>
            </div>
          ))}
          {price.discountPct > 0 && (
            <div className="flex justify-between gap-3">
              <dt className="text-muted">
                Descuento {formatPct(price.discountPct)}
                {p.discount_code && <span className="ml-2 rounded-md bg-violet/15 px-2 py-0.5 font-mono text-xs text-ghost [overflow-wrap:anywhere]">{p.discount_code}</span>}
              </dt>
              <dd className="font-mono text-[#FCD34D]">− {formatEUR(price.discount)}</dd>
            </div>
          )}
          <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-white/10 pt-2.5">
            <dt className="font-medium">Precio total</dt>
            <dd className="font-mono text-base font-semibold text-violet-soft">{formatEUR(Number(p.total_price))}</dd>
          </div>
        </dl>
      </Block>

      <Block id="pd-contract" title="Condiciones contractuales" icon={<FileSignature size={16} />}>
        <dl>
          <dt className="eyebrow mb-1">Método de pago</dt>
          <dd className="text-sm">
            {p.payment_method ? (
              <span className="inline-flex items-center gap-2"><PaymentMethodIcon method={p.payment_method} /> {PAYMENT_METHOD_LABEL[p.payment_method]}</span>
            ) : '—'}
          </dd>
        </dl>
      </Block>

      <Block id="pd-milestones" title="Hitos de pago y estado de cobros" icon={<Receipt size={16} />} extra={milestones.length || undefined}>
        {milestones.length > 0 && (
          <ul className="mb-4 divide-y divide-white/5 rounded-control border border-white/5">
            {milestones.map((m, i) => (
              <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                <button type="button" onClick={() => togglePaid(m)} className="btn-icon -ml-1 shrink-0"
                  aria-pressed={m.paid} aria-label={`${m.paid ? 'Marcar como pendiente' : 'Marcar como pagado'}: ${m.description}`}
                  title={m.paid ? 'Marcar como pendiente' : 'Marcar como pagado'}>
                  {m.paid ? <CheckCircle2 size={20} className="text-success" /> : <Circle size={20} className="text-muted" />}
                </button>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{m.description}</span>
                  <span className="block text-xs text-muted">
                    {formatPct(m.percentage)}
                    {m.dueDate && <> · vence {formatDate(m.dueDate)}</>}
                    {m.paid && m.paidAt && <> · pagado el {formatDate(m.paidAt)}</>}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className={`block font-mono text-sm ${m.paid ? 'text-success' : 'text-ghost'}`}>{formatEUR(summary.amounts[i])}</span>
                  <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    m.paid ? 'bg-success/15 text-success' : 'bg-[#F59E0B]/15 text-[#FCD34D]'}`}>
                    {m.paid ? 'Pagado' : 'Pendiente'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <PaymentSummary data={summary} />
      </Block>

      <Block id="pd-notes" title="Notas" icon={<StickyNote size={16} />} extra={notes.length || undefined}>
        {notesError ? (
          <p className="text-sm text-danger">{notesError}</p>
        ) : notes.length === 0 ? (
          <p className="text-sm text-muted">Este proyecto no tiene notas. Créalas desde el lápiz de editar (arriba) o desde la pantalla Kanban.</p>
        ) : (
          <>
            {/* Móvil: vista previa; al pulsar se abre la nota completa para leerla y editarla */}
            <ul className="flex flex-col gap-2 md:hidden">
              {notes.map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => setOpenNoteId(n.id)}
                    className={`block w-full rounded-card border p-3.5 text-left transition-colors active:brightness-125 ${(NOTE_COLORS[n.color] ?? NOTE_COLORS.violet).card}`}>
                    {n.title && <span className="mb-1 block text-sm font-semibold text-ghost [overflow-wrap:anywhere]">{n.title}</span>}
                    <span className={`line-clamp-3 whitespace-pre-line text-sm leading-relaxed [overflow-wrap:anywhere] ${n.content.trim() ? 'text-ghost' : 'text-muted'}`}>
                      {n.content.trim() || (n.title ? 'Sin descripción' : 'Nota vacía')}
                    </span>
                    <span className="mt-2 flex items-center justify-between font-mono text-[11px] text-muted">
                      {formatDate(n.created_at)}
                      <span className="flex items-center gap-1 font-body text-violet-soft">Abrir <ChevronRight size={13} /></span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {/* Escritorio: notas editables en línea, como hasta ahora */}
            <ul className="hidden gap-3 md:grid md:grid-cols-2">
              {notes.map((n) => (
                <li key={n.id}><NoteCard note={n} compact onSave={(v) => onNoteSave(n.id, v)} onDelete={() => onNoteDelete(n)} /></li>
              ))}
            </ul>
          </>
        )}
        <NoteDialog note={openNote} onClose={() => setOpenNoteId(null)}
          onSave={(v) => onNoteSave(openNote!.id, v)}
          onDelete={() => { const n = openNote; setOpenNoteId(null); if (n) onNoteDelete(n) }} />
      </Block>

      <Block id="pd-files" title="Ficheros adjuntos" icon={<Paperclip size={16} />}>
        <AttachmentsPanel idPrefix="pd-files" owner={{ kind: 'project', id: p.id }} />
      </Block>
    </div>
  )
}
