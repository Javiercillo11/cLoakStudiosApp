import { useRef, useState, type FormEvent } from 'react'
import { Briefcase, CircleAlert, Plus, SquareKanban, StickyNote, Trash2, X } from 'lucide-react'
import type { KanbanColumn, Note, NoteColor, Objective, Priority, Project } from '../lib/types'
import { NOTE_COLORS } from '../lib/noteColors'
import { PRIORITIES, PRIORITY } from '../lib/kanban'
import { formatDate } from '../lib/format'
import { Modal } from './Modal'
import { Dropdown } from './Dropdown'
import { UnsavedChangesDialog, useWarnOnUnload } from './UnsavedChangesDialog'

export type ProjectRef = Pick<Project, 'id' | 'client_name' | 'business_name' | 'created_at'>

interface Props {
  /** null = tarea nueva */
  task: Note | null
  /** Columna inicial de una tarea nueva */
  columnId: string | null
  columns: KanbanColumn[]
  projects: ProjectRef[]
  onSave: (values: Partial<Note>) => Promise<void>
  onDelete: () => void
  onClose: () => void
}

/** Crear o editar una tarea del tablero. Se monta al abrirse: el estado inicial sale de las props. */
export function TaskDialog({ task, columnId, columns, projects, onSave, onDelete, onClose }: Props) {
  const [initial] = useState(() => ({
    title: task?.title ?? '',
    content: task?.content ?? '',
    project_id: task?.project_id ?? '',
    column_id: (task ? task.column_id : columnId) ?? '',
    priority: task?.priority ?? ('media' as Priority),
    color: task?.color ?? ('violet' as NoteColor),
    due_date: task?.due_date ?? '',
    objectives: task?.objectives ?? ([] as Objective[]),
  }))
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [askSave, setAskSave] = useState(false)
  const set = (v: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...v }))

  /** Objetivo recién añadido: recibe el foco */
  const added = useRef('')
  const addObjective = () => {
    added.current = crypto.randomUUID()
    set({ objectives: [...draft.objectives, { id: added.current, text: '', done: false }] })
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  useWarnOnUnload(dirty)
  const requestClose = () => { if (!saving) dirty ? setAskSave(true) : onClose() }

  const save = async () => {
    if (!draft.title.trim() && !draft.content.trim()) return setError('Escribe un título para la tarea.')
    setSaving(true)
    setError(null)
    try {
      await onSave({
        title: draft.title.trim(),
        content: draft.content.trim(),
        project_id: draft.project_id || null,
        priority: draft.priority,
        color: draft.color,
        due_date: draft.due_date || null,
        objectives: draft.objectives.map((o) => ({ ...o, text: o.text.trim() })).filter((o) => o.text),
        // Al cambiar de columna desde aquí, la tarea sale la primera
        ...(!task || draft.column_id !== initial.column_id ? { column_id: draft.column_id || null, position: 0 } : {}),
      })
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); save() }

  const projectOptions = [
    { value: '', label: 'Sin proyecto', icon: <StickyNote size={16} className="shrink-0 text-muted" /> },
    ...projects.map((p) => ({
      value: p.id, label: p.client_name, hint: p.business_name || undefined,
      icon: <Briefcase size={16} className="shrink-0 text-violet-soft" />,
    })),
  ]
  const columnOptions = [
    ...(initial.column_id && columns.length ? [] : [{ value: '', label: 'Sin columna' }]),
    ...columns.map((c) => ({ value: c.id, label: c.name, icon: <SquareKanban size={16} className="shrink-0 text-violet-soft" /> })),
  ]

  return (
    <Modal open title={task ? 'Editar tarea' : 'Nueva tarea'} onClose={requestClose}>
      <form onSubmit={submit} noValidate>
        <label className="label" htmlFor="t-title">Título</label>
        <input id="t-title" className="input" maxLength={200} autoFocus={!task} value={draft.title}
          onChange={(e) => set({ title: e.target.value })} />

        <label className="label mt-4" htmlFor="t-content">Descripción <span className="text-muted">(opcional)</span></label>
        <textarea id="t-content" rows={5} className="input resize-y" value={draft.content}
          onChange={(e) => set({ content: e.target.value })} />

        <span className="label mt-4" id="t-objectives-label">Objetivos <span className="text-muted">(opcional)</span></span>
        <ul className="flex flex-col gap-2" aria-labelledby="t-objectives-label">
          {draft.objectives.map((o, i) => (
            <li key={o.id} className="flex items-center gap-1">
              <input className="input" maxLength={300} aria-label={`Objetivo ${i + 1}`} autoFocus={o.id === added.current} value={o.text}
                onChange={(e) => set({ objectives: draft.objectives.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })}
                // Intro pasa al siguiente objetivo en lugar de guardar la tarea
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (o.text.trim()) addObjective() } }} />
              <button type="button" className="btn-icon shrink-0 hover:text-danger" aria-label={`Quitar objetivo ${i + 1}`} title="Quitar objetivo"
                onClick={() => set({ objectives: draft.objectives.filter((x) => x.id !== o.id) })}><X size={16} /></button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={addObjective} className="btn-ghost mt-1 min-h-9 px-3 text-violet-soft"><Plus size={15} /> Añadir objetivo</button>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="min-w-0">
            <label id="t-project-label" className="label" htmlFor="t-project">Proyecto</label>
            <Dropdown id="t-project" labelId="t-project-label" options={projectOptions} value={draft.project_id}
              onChange={(project_id) => set({ project_id })} />
          </div>
          <div className="min-w-0">
            <label id="t-column-label" className="label" htmlFor="t-column">Columna</label>
            <Dropdown id="t-column" labelId="t-column-label" options={columnOptions} value={draft.column_id}
              onChange={(column_id) => set({ column_id })} />
          </div>
          <div>
            <span className="label" id="t-priority-label">Prioridad</span>
            <div className="grid grid-cols-4 gap-1 rounded-control border border-white/10 bg-obsidian p-1" role="radiogroup" aria-labelledby="t-priority-label">
              {PRIORITIES.map((p) => (
                <button key={p} type="button" role="radio" aria-checked={draft.priority === p} onClick={() => set({ priority: p })}
                  className={`flex min-h-9 items-center justify-center gap-1 rounded-lg px-1 text-xs font-medium transition-colors sm:min-h-8 ${
                    draft.priority === p ? PRIORITY[p].chip : 'text-muted hover:bg-white/5 hover:text-ghost'}`}>
                  {p === 'urgente' && <CircleAlert size={13} strokeWidth={2.5} aria-hidden />}{PRIORITY[p].label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="t-due">Fecha fin <span className="text-muted">(opcional)</span></label>
            <input id="t-due" type="date" className="input font-mono" value={draft.due_date}
              onChange={(e) => set({ due_date: e.target.value })} />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="flex items-center gap-2">
            <span className="label mb-0">Color</span>
            <div className="flex" role="radiogroup" aria-label="Color">
              {(Object.keys(NOTE_COLORS) as NoteColor[]).map((k) => (
                <button type="button" key={k} role="radio" aria-checked={draft.color === k} aria-label={NOTE_COLORS[k].label}
                  onClick={() => set({ color: k })} className="group grid h-10 w-9 place-items-center sm:h-8 sm:w-8">
                  <span className={`h-5 w-5 rounded-full ${NOTE_COLORS[k].swatch} ${draft.color === k ? 'ring-2 ring-ghost ring-offset-2 ring-offset-carbon' : 'opacity-60 group-hover:opacity-100'}`} />
                </button>
              ))}
            </div>
          </div>
          {task && <p className="text-xs text-muted">Creada el <span className="font-mono">{formatDate(task.created_at)}</span></p>}
        </div>

        {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
        <div className="mt-6 flex items-center gap-2">
          {task && (
            <button type="button" onClick={onDelete} className="btn-icon -ml-2 hover:text-danger" aria-label="Eliminar tarea" title="Eliminar tarea">
              <Trash2 size={18} />
            </button>
          )}
          <button type="button" onClick={requestClose} className="btn-ghost ml-auto">Cancelar</button>
          <button type="submit" className="btn-primary" disabled={saving || (!!task && !dirty)}>
            {!task && <Plus size={16} />} {saving ? 'Guardando…' : task ? 'Guardar' : 'Crear tarea'}
          </button>
        </div>
      </form>

      <UnsavedChangesDialog open={askSave} saving={saving}
        onCancel={() => setAskSave(false)}
        onDiscard={onClose}
        onSave={() => { setAskSave(false); save() }} />
    </Modal>
  )
}
