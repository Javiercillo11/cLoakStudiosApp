import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type React from 'react'
import { Briefcase, ChevronDown, Plus, StickyNote, UserRound } from 'lucide-react'
import { useTable } from '../hooks/useTable'
import type { Note, NoteColor, Project } from '../lib/types'
import { NOTE_COLORS } from '../lib/noteColors'
import { ProjectsHeader } from '../components/ProjectsTabs'
import { StateMessage } from '../components/StateMessage'
import { Modal } from '../components/Modal'
import { Dropdown } from '../components/Dropdown'
import { NoteCard } from '../components/NoteCard'

type ProjectRef = Pick<Project, 'id' | 'client_name' | 'business_name' | 'created_at'>

function NewNoteDialog({ open, projects, onClose, onCreate }: {
  open: boolean
  projects: ProjectRef[]
  onClose: () => void
  onCreate: (values: Partial<Note>) => Promise<void>
}) {
  const [projectId, setProjectId] = useState('')
  const [content, setContent] = useState('')
  const [color, setColor] = useState<NoteColor>('violet')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const options = [
    { value: '', label: 'Nota libre', hint: 'Sin proyecto asociado', icon: <StickyNote size={16} className="shrink-0 text-muted" /> },
    ...projects.map((p) => ({
      value: p.id, label: p.client_name, hint: p.business_name || undefined,
      icon: <Briefcase size={16} className="shrink-0 text-violet-soft" />,
    })),
  ]

  const reset = () => { setProjectId(''); setContent(''); setColor('violet'); setError(null) }
  const close = () => { reset(); onClose() }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await onCreate({ project_id: projectId || null, content: content.trim(), color })
      close()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} title="Nueva nota" onClose={close}>
      <form onSubmit={submit} noValidate>
        <label id="n-project-label" className="label" htmlFor="n-project">¿A qué va asociada?</label>
        <Dropdown id="n-project" labelId="n-project-label" options={options} value={projectId} onChange={setProjectId} />

        <label className="label mt-4" htmlFor="n-content">Contenido <span className="text-muted">(opcional)</span></label>
        <textarea id="n-content" rows={3} className="input resize-y" placeholder="Escribe algo…"
          value={content} onChange={(e) => setContent(e.target.value)} />

        <div className="mt-3 flex items-center gap-2">
          <span className="label mb-0">Color</span>
          <div className="flex" role="radiogroup" aria-label="Color">
            {(Object.keys(NOTE_COLORS) as NoteColor[]).map((k) => (
              <button type="button" key={k} role="radio" aria-checked={color === k} aria-label={NOTE_COLORS[k].label}
                onClick={() => setColor(k)} className="group grid h-10 w-9 place-items-center sm:h-8 sm:w-8">
                <span className={`h-5 w-5 rounded-full ${NOTE_COLORS[k].swatch} ${color === k ? 'ring-2 ring-ghost ring-offset-2 ring-offset-carbon' : 'opacity-60 group-hover:opacity-100'}`} />
              </button>
            ))}
          </div>
        </div>

        {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={close} className="btn-ghost flex-1 sm:flex-none">Cancelar</button>
          <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={saving}><Plus size={16} /> Crear nota</button>
        </div>
      </form>
    </Modal>
  )
}

const OPEN_KEY = 'cloak-notes-open'

interface Group { key: string; title: string; subtitle?: string; notes: Note[] }

/** Grupo plegable de notas. Empieza cerrado; el contenido se anima al abrir. */
function NoteGroup({ group: g, open, onToggle, icon, onSave, onDelete }: {
  group: Group
  open: boolean
  onToggle: () => void
  icon: React.ReactNode
  onSave: (id: string, v: Partial<Note>) => Promise<void>
  onDelete: (id: string) => Promise<void>
}) {
  // Las notas se montan al abrir el grupo por primera vez y se quedan montadas (así el cierre también se anima)
  const [mounted, setMounted] = useState(open)
  useEffect(() => { if (open) setMounted(true) }, [open])
  return (
    <section aria-labelledby={`notes-${g.key}`} className="rounded-card border border-white/5 bg-carbon/40">
      <h3>
        <button type="button" id={`notes-${g.key}`} onClick={onToggle}
          aria-expanded={open} aria-controls={`notes-list-${g.key}`}
          className="flex w-full items-center gap-3 rounded-card px-3 py-2.5 text-left transition-colors hover:bg-white/[0.03] sm:px-4">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-control bg-violet/15 text-violet-soft">{icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-semibold">{g.title}</span>
            {g.subtitle && <span className="block truncate text-xs font-normal text-muted">{g.subtitle}</span>}
          </span>
          <span className="shrink-0 font-mono text-xs text-muted">{g.notes.length}</span>
          <ChevronDown size={18} aria-hidden
            className={`shrink-0 text-muted transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      <div id={`notes-list-${g.key}`} role="region" aria-labelledby={`notes-${g.key}`}
        {...(open ? {} : { inert: '' })}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
        <div className="min-h-0 overflow-hidden">
          {/* Solo se montan las notas de grupos abiertos alguna vez: con muchas notas, la pantalla carga más rápido */}
          {mounted && (
            <div className="grid gap-4 border-t border-white/5 p-3 sm:grid-cols-2 sm:p-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {g.notes.map((n) => (
                <NoteCard key={n.id} note={n} onSave={(v) => onSave(n.id, v)} onDelete={() => onDelete(n.id)} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function Category({ id, title, icon, count, children }: { id: string; title: string; icon: React.ReactNode; count: number; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 flex items-center gap-2 border-b border-white/5 pb-2 text-lg font-semibold">
        <span className="text-violet-soft">{icon}</span> {title}
        <span className="font-mono text-xs font-normal text-muted">{count}</span>
      </h2>
      {children}
    </section>
  )
}

export function Notes() {
  const { rows, loading, error, insert, update, remove } = useTable<Note>('notes')
  const projects = useTable<ProjectRef>('projects', 'id, client_name, business_name, created_at')
  const projectById = useMemo(() => new Map(projects.rows.map((p) => [p.id, p])), [projects.rows])
  const [creating, setCreating] = useState(false)

  // Grupos abiertos (por defecto todos cerrados; se recuerda en este navegador)
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]') as string[]) } catch { return new Set() }
  })
  const toggleGroup = (key: string) =>
    setOpenGroups((cur) => {
      const next = new Set(cur)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      try { localStorage.setItem(OPEN_KEY, JSON.stringify([...next])) } catch { /* sin almacenamiento */ }
      return next
    })

  // Personales: notas sin proyecto. Clientes: un grupo por proyecto (el de la nota más reciente primero).
  // Las notas ya vienen ordenadas por fecha descendente.
  const { personal, clients } = useMemo(() => {
    const byProject = new Map<string, Note[]>()
    const free: Note[] = []
    for (const n of rows) {
      if (n.project_id && projectById.has(n.project_id)) {
        const list = byProject.get(n.project_id) ?? []
        list.push(n)
        byProject.set(n.project_id, list)
      } else free.push(n)
    }
    const clients: Group[] = [...byProject].map(([id, notes]) => {
      const p = projectById.get(id)!
      return { key: id, title: p.business_name?.trim() || p.client_name, subtitle: p.business_name?.trim() ? p.client_name : undefined, notes }
    })
    const personal: Group = { key: 'free', title: 'Mis notas', subtitle: 'Sin proyecto asociado', notes: free }
    return { personal, clients }
  }, [rows, projectById])

  const clientCount = clients.reduce((n, g) => n + g.notes.length, 0)
  const save = (id: string, v: Partial<Note>) => update(id, v)

  return (
    <>
      <ProjectsHeader eyebrow="Ideas y recordatorios" title="Notas"
        action={<button onClick={() => setCreating(true)} className="btn-primary"><Plus size={16} /> Nueva nota</button>} />
      {error ? (
        <StateMessage title="No se pudieron cargar las notas" tone="error">{error}</StateMessage>
      ) : loading || projects.loading ? (
        <StateMessage title="Cargando…" />
      ) : rows.length === 0 ? (
        <StateMessage title="Sin notas">Apunta ideas, tareas o recordatorios rápidos.</StateMessage>
      ) : (
        <div className="flex flex-col gap-10">
          <Category id="notes-personal" title="Personales" icon={<UserRound size={18} />} count={personal.notes.length}>
            {personal.notes.length === 0 ? (
              <p className="text-sm text-muted">No tienes notas personales. Crea una sin asociarla a ningún proyecto.</p>
            ) : (
              <NoteGroup group={personal} open={openGroups.has(personal.key)} onToggle={() => toggleGroup(personal.key)}
                icon={<StickyNote size={16} />} onSave={save} onDelete={remove} />
            )}
          </Category>

          <Category id="notes-clients" title="Clientes" icon={<Briefcase size={18} />} count={clientCount}>
            {clients.length === 0 ? (
              <p className="text-sm text-muted">Ningún proyecto tiene notas todavía.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {clients.map((g) => (
                  <NoteGroup key={g.key} group={g} open={openGroups.has(g.key)} onToggle={() => toggleGroup(g.key)}
                    icon={<Briefcase size={16} />} onSave={save} onDelete={remove} />
                ))}
              </div>
            )}
          </Category>
        </div>
      )}

      <NewNoteDialog open={creating} projects={projects.rows} onClose={() => setCreating(false)}
        onCreate={async (v) => { await insert(v) }} />
    </>
  )
}
