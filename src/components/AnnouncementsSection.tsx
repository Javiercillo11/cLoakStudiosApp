import { useEffect, useRef, useState, type FormEvent } from 'react'
import type React from 'react'
import { CircleCheck, Clock, Download, ImagePlus, Megaphone, Pencil, Plus, Trash2, TriangleAlert, XCircle, type LucideIcon } from 'lucide-react'
import { useTable } from '../hooks/useTable'
import type { Announcement, Ink } from '../lib/types'
import { formatPct } from '../lib/format'
import {
  POSTERS, announcementStatus, announcementToDraft, deleteAnnouncement, posterUrl, preparePoster, saveAnnouncement, validateAnnouncement,
  type AnnouncementDraft, type AnnouncementStatus, type Poster, type PosterKind,
} from '../lib/announcements'
import { ConfirmDialog } from './ConfirmDialog'
import { Modal } from './Modal'
import { StateMessage } from './StateMessage'

const EMPTY: AnnouncementDraft = { name: '', code: '', discount: '', starts: '', ends: '' }
const KINDS: PosterKind[] = ['pc', 'mobile']

const STATUS: Record<AnnouncementStatus, { label: string; chip: string; icon: LucideIcon }> = {
  activo: { label: 'Activo', chip: 'bg-[#16A34A]/15 text-success', icon: CircleCheck },
  proximamente: { label: 'Próximamente', chip: 'bg-[#EAB308]/15 text-[#FDE047]', icon: Clock },
  expirado: { label: 'Expirado', chip: 'bg-danger/10 text-danger', icon: XCircle },
}

const dateTime = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Cartel con el contador y el botón en el mismo sitio en que los pone la web */
function PosterPreview({ kind, url, ink }: { kind: PosterKind; url: string; ink: Ink }) {
  const f = POSTERS[kind]
  const z = f.counter
  const b = f.button
  return (
    <div className="relative overflow-hidden rounded-lg [container-type:inline-size]" style={{ aspectRatio: `${f.width} / ${f.height}` }}>
      <img src={url} alt={`${f.label} del anuncio`} className="h-full w-full object-cover" />
      <div aria-hidden className={`absolute flex flex-col justify-center rounded border border-dashed font-bold ${
        ink === 'dark' ? 'border-black/40 text-black' : 'border-white/50 text-white'}`}
        style={{
          left: `${(z.x / f.width) * 100}%`, top: `${(z.y / f.height) * 100}%`,
          width: `${(z.width / f.width) * 100}%`, height: `${(z.height / f.height) * 100}%`,
          paddingLeft: '1%', fontSize: kind === 'pc' ? '4.6cqw' : '10cqw', lineHeight: 1,
        }}>
        <span className="flex justify-between pr-[4%] tabular-nums"><span>00</span><span>00</span><span>00</span><span>00</span></span>
      </div>
      <div aria-hidden className="absolute grid place-items-center rounded-full border border-white/50 bg-black font-medium text-white"
        style={{
          left: `${(b.x / f.width) * 100}%`, top: `${(b.y / f.height) * 100}%`,
          width: `${(b.width / f.width) * 100}%`, height: `${(b.height / f.height) * 100}%`,
          fontSize: `${(68 / f.width) * 100}cqw`, lineHeight: 1,
        }}>
        Pide tu proyecto
      </div>
    </div>
  )
}

/** Anuncios de la web: el que esté activo se muestra al entrar en cloakstudios.app con su cuenta atrás */
export function AnnouncementsSection() {
  const { rows, loading, error, reload } = useTable<Announcement>('announcements')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Announcement | null>(null)
  const [draft, setDraft] = useState<AnnouncementDraft>(EMPTY)
  const [posters, setPosters] = useState<Partial<Record<PosterKind, Poster & { url: string }>>>({})
  const [posterErrors, setPosterErrors] = useState<Partial<Record<PosterKind, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState<Announcement | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  /** Cambia en cada apertura: descarta un cartel que termine de prepararse con el formulario ya cerrado */
  const session = useRef(0)

  // El estado depende de la hora: se repasa cada 30 s
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])

  const clearPosters = () => {
    session.current++
    setPosters((p) => { KINDS.forEach((k) => p[k] && URL.revokeObjectURL(p[k].url)); return {} })
    setPosterErrors({})
  }
  const openForm = (a: Announcement | null) => {
    clearPosters()
    setEditing(a)
    setDraft(a ? announcementToDraft(a) : EMPTY)
    setFormError(null)
    setOpen(true)
  }
  const close = () => { if (!saving) { setOpen(false); clearPosters() } }

  const pick = async (kind: PosterKind, file?: File) => {
    if (!file) return
    const id = session.current
    try {
      const poster = await preparePoster(kind, file)
      if (id !== session.current) return
      setPosters((p) => {
        if (p[kind]) URL.revokeObjectURL(p[kind].url)
        return { ...p, [kind]: { ...poster, url: URL.createObjectURL(poster.blob) } }
      })
      setPosterErrors((e) => ({ ...e, [kind]: undefined }))
    } catch (err) {
      if (id === session.current) setPosterErrors((e) => ({ ...e, [kind]: (err as Error).message }))
    }
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const bad = validateAnnouncement(draft)
    if (bad) return setFormError(bad)
    const missing = editing ? undefined : KINDS.find((k) => !posters[k])
    if (missing) return setFormError(`Falta la ${POSTERS[missing].label.replace('Imagen', 'imagen')}.`)
    setSaving(true)
    setFormError(null)
    try {
      await saveAnnouncement(editing, draft, posters)
      await reload()
      setNow(Date.now())
      setOpen(false)
      clearPosters()
    } catch (err) {
      setFormError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    try {
      await deleteAnnouncement(toDelete)
      setDeleteError(null)
      await reload()
    } catch (err) {
      setDeleteError((err as Error).message)
    }
    setToDelete(null)
  }

  const field = (key: keyof AnnouncementDraft, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="min-w-0">
      <label className="label" htmlFor={`a-${key}`}>{label}</label>
      <input id={`a-${key}`} {...props} className={`input min-w-0 [color-scheme:dark] ${props.className ?? ''}`} value={draft[key]}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
    </div>
  )

  return (
    <section aria-labelledby="announcements-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="announcements-title" className="flex items-center gap-2 text-lg font-semibold">
          <Megaphone size={18} className="text-violet-soft" /> Anuncios
          {rows.length > 0 && <span className="font-mono text-xs font-normal text-muted">{rows.length}</span>}
        </h2>
        <button type="button" onClick={() => openForm(null)} disabled={loading || !!error} className="btn-ghost border border-white/10">
          <Plus size={16} /> Nuevo anuncio
        </button>
      </div>
      {deleteError && <p className="mb-4 text-sm text-danger" role="alert">{deleteError}</p>}
      {error ? (
        <StateMessage title="No se pudieron cargar los anuncios" tone="error">
          {error}
          {/announcements|schema cache|does not exist/i.test(error) && (
            <p className="mt-2">Falta ejecutar la migración <code>supabase/migrations/018_announcements.sql</code> en Supabase.</p>
          )}
        </StateMessage>
      ) : loading ? (
        <StateMessage title="Cargando…" />
      ) : rows.length === 0 ? (
        <StateMessage title="Aún no hay anuncios">
          Crea uno con sus fechas y sus dos carteles: la web lo mostrará sola mientras esté activo.
        </StateMessage>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {rows.map((a) => {
            const st = STATUS[announcementStatus(a, now)]
            return (
              <article key={a.id} className="card flex flex-col overflow-hidden transition-colors hover:border-violet/30">
                <img src={posterUrl(a.image_pc)} alt="" loading="lazy" className="w-full bg-obsidian object-cover"
                  style={{ aspectRatio: `${POSTERS.pc.width} / ${POSTERS.pc.height}` }} />
                <div className="flex flex-1 flex-col p-4 sm:p-5">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <h3 className="min-w-0 break-words text-lg font-semibold">{a.name}</h3>
                    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${st.chip}`}>
                      <st.icon size={13} aria-hidden /> {st.label}
                    </span>
                  </div>
                  <p className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                    <span className="rounded-md bg-violet/15 px-2 py-0.5 font-mono text-xs text-ghost [overflow-wrap:anywhere]">{a.code}</span>
                    <span className="font-mono text-violet-soft">−{formatPct(Number(a.discount_pct))}</span>
                  </p>
                  <dl className="flex-1 text-xs text-muted">
                    <div className="flex gap-2"><dt className="w-10">Inicio</dt><dd className="font-mono">{dateTime.format(new Date(a.starts_at))}</dd></div>
                    <div className="mt-1 flex gap-2"><dt className="w-10">Fin</dt><dd className="font-mono">{dateTime.format(new Date(a.ends_at))}</dd></div>
                  </dl>
                  <div className="mt-4 flex justify-end gap-1 border-t border-white/5 pt-2">
                    <button type="button" onClick={() => openForm(a)} className="btn-icon" aria-label={`Editar ${a.name}`}><Pencil size={16} /></button>
                    <button type="button" onClick={() => setToDelete(a)} className="btn-icon hover:text-danger" aria-label={`Eliminar ${a.name}`}><Trash2 size={16} /></button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <Modal open={open} title={editing ? 'Editar anuncio' : 'Nuevo anuncio'} onClose={close}>
        <form onSubmit={save} noValidate className="flex flex-col gap-4">
          {field('name', 'Nombre', { maxLength: 120, placeholder: 'Navidad 2026' })}
          <div className="grid grid-cols-2 gap-4">
            {field('code', 'Código de descuento', { maxLength: 40, placeholder: 'NAVIDAD10', className: 'font-mono uppercase placeholder:normal-case', autoCapitalize: 'characters', spellCheck: false })}
            {field('discount', 'Descuento (%)', { inputMode: 'decimal', placeholder: '10', className: 'font-mono' })}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field('starts', 'Fecha de inicio', { type: 'datetime-local' })}
            {field('ends', 'Fecha de fin', { type: 'datetime-local' })}
          </div>
          <div className="grid items-start gap-4 sm:grid-cols-[1.6fr_1fr]">
            {KINDS.map((kind) => {
              const f = POSTERS[kind]
              const poster = posters[kind]
              const url = poster?.url ?? (editing ? posterUrl(kind === 'pc' ? editing.image_pc : editing.image_mobile) : null)
              const ink = poster?.ink ?? (editing ? (kind === 'pc' ? editing.ink_pc : editing.ink_mobile) : 'dark')
              return (
                <div key={kind} className="min-w-0 rounded-control border border-white/10 p-3">
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="text-sm font-medium">{f.label}</p>
                    <p className="font-mono text-xs text-muted">{f.width} × {f.height} px</p>
                  </div>
                  {url && <PosterPreview kind={kind} url={url} ink={ink} />}
                  <div className="mt-2 flex flex-wrap gap-1">
                    <label className="btn-ghost cursor-pointer border border-white/10 px-3 focus-within:ring-2 focus-within:ring-violet-soft">
                      <ImagePlus size={16} /> {url ? 'Cambiar' : 'Elegir imagen'}
                      <input id={`a-img-${kind}`} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label={f.label}
                        onChange={(e) => { pick(kind, e.target.files?.[0]); e.target.value = '' }} />
                    </label>
                    <a href={`${import.meta.env.BASE_URL}anuncios/${f.template}`} download className="btn-ghost px-3 text-violet-soft">
                      <Download size={16} /> Plantilla
                    </a>
                  </div>
                  {posterErrors[kind] && <p className="mt-2 text-sm text-danger" role="alert">{posterErrors[kind]}</p>}
                  {poster?.busy && (
                    <p className="mt-2 flex gap-2 text-xs text-[#FCD34D]" role="status">
                      <TriangleAlert size={14} className="mt-0.5 shrink-0" />
                      La zona del contador no está vacía: los números de la web se verán encima de lo que hay dibujado.
                    </p>
                  )}
                </div>
              )
            })}
          </div>
          <p className="text-xs text-muted">La web pone la cuenta atrás (recuadro punteado), el botón «Pide tu proyecto» y la X de cerrar: deja esos huecos vacíos en el diseño. El código escrito en el cartel debe ser el mismo que el de este formulario.</p>
          {formError && <p className="text-sm text-danger" role="alert">{formError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} className="btn-ghost flex-1 sm:flex-none">Cancelar</button>
            <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={!!toDelete} title="Eliminar anuncio"
        message={`¿Eliminar "${toDelete?.name}" y sus carteles? Si está activo, dejará de salir en la web.`}
        onCancel={() => setToDelete(null)} onConfirm={confirmDelete} />
    </section>
  )
}
