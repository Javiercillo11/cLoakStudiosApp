import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Briefcase, CalendarCheck, CalendarPlus, Check, Pencil, Plus, SquareKanban, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Note, Objective, TaskNote } from '../lib/types'
import { NOTE_COLORS } from '../lib/noteColors'
import { today } from '../lib/kanban'
import { formatDate } from '../lib/format'
import { Modal } from './Modal'
import { ConfirmDialog } from './ConfirmDialog'
import { PriorityChip } from './TaskCard'
import { UnsavedChangesDialog, useWarnOnUnload } from './UnsavedChangesDialog'

const dateTime = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

interface Props {
  task: Note
  projectName?: string
  columnName: string
  onObjectives: (objectives: Objective[]) => Promise<void>
  onEdit: () => void
  onDelete: () => void
  onClose: () => void
}

/** Tarea en modo vista: se leen sus datos, se marcan objetivos y se añaden notas. Lo demás se cambia con el lápiz. */
export function TaskView({ task, projectName, columnName, onObjectives, onEdit, onDelete, onClose }: Props) {
  const [error, setError] = useState<string | null>(null)

  // ───────── Objetivos ─────────
  /** Lista provisional hasta que el último cambio está guardado */
  const [draft, setDraft] = useState<Objective[] | null>(null)
  const objectives = draft ?? task.objectives ?? []
  const done = objectives.filter((o) => o.done).length
  const queue = useRef<Promise<void>>(Promise.resolve())
  const last = useRef(0)

  const toggle = (id: string) => {
    const next = objectives.map((o) => (o.id === id ? { ...o, done: !o.done } : o))
    const n = ++last.current
    setDraft(next)
    setError(null)
    queue.current = queue.current.then(async () => {
      try {
        await onObjectives(next)
      } catch (err) {
        setError(`No se pudo guardar el objetivo: ${(err as Error).message}`)
      }
      if (n === last.current) setDraft(null)
    })
  }

  // ───────── Notas ─────────
  const [notes, setNotes] = useState<TaskNote[] | null>(null)
  const [notesError, setNotesError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState<TaskNote | null>(null)
  const [askSave, setAskSave] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('task_notes').select('*').eq('task_id', task.id).order('created_at', { ascending: false })
    if (error) setNotesError(`No se pudieron cargar las notas: ${error.message}`)
    else setNotes(data as TaskNote[])
  }, [task.id])
  useEffect(() => { load() }, [load])

  const addNote = async () => {
    if (!text.trim() || saving) return false
    setSaving(true)
    setNotesError(null)
    const { error } = await supabase.from('task_notes').insert({ task_id: task.id, content: text.trim() })
    if (error) setNotesError(`No se pudo añadir la nota: ${error.message}`)
    else {
      setText('')
      await load()
    }
    setSaving(false)
    return !error
  }
  const removeNote = async () => {
    const n = toDelete
    setToDelete(null)
    if (!n) return
    setNotesError(null)
    const { error } = await supabase.from('task_notes').delete().eq('id', n.id)
    if (error) setNotesError(`No se pudo eliminar la nota: ${error.message}`)
    else setNotes((l) => l && l.filter((x) => x.id !== n.id))
  }

  const pending = !!text.trim()
  useWarnOnUnload(pending)
  const requestClose = () => { if (!saving) pending ? setAskSave(true) : onClose() }
  const overdue = !!task.due_date && task.due_date < today()

  return (
    <Modal open title={task.title || 'Tarea'} onClose={requestClose}
      actions={
        <>
          <button type="button" onClick={onDelete} className="btn-icon hover:text-danger" aria-label="Eliminar tarea" title="Eliminar tarea"><Trash2 size={17} /></button>
          <button type="button" onClick={onEdit} className="btn-icon" aria-label="Editar tarea" title="Editar tarea"><Pencil size={17} /></button>
        </>
      }>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
        <span className="flex items-center gap-2">
          <span className={`h-3 w-3 rounded-full ${(NOTE_COLORS[task.color] ?? NOTE_COLORS.violet).swatch}`} aria-hidden />
          <PriorityChip priority={task.priority} />
        </span>
        <span className="flex min-w-0 items-center gap-1.5"><SquareKanban size={14} className="shrink-0 text-violet-soft" aria-hidden /><span className="truncate">{columnName}</span></span>
        {projectName && <span className="flex min-w-0 items-center gap-1.5"><Briefcase size={14} className="shrink-0 text-violet-soft" aria-hidden /><span className="truncate">{projectName}</span></span>}
        <span className="flex items-center gap-1.5"><CalendarPlus size={14} aria-hidden />Creada el {formatDate(task.created_at)}</span>
        {task.due_date && (
          <span className={`flex items-center gap-1.5 ${overdue ? 'text-danger' : ''}`}>
            <CalendarCheck size={14} aria-hidden />{overdue ? 'Terminaba' : 'Termina'} el {formatDate(task.due_date)}
          </span>
        )}
      </div>

      {task.content.trim() && (
        <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-ghost [overflow-wrap:anywhere]">{task.content}</p>
      )}

      <section aria-labelledby="tv-objectives" className="mt-6 border-t border-white/5 pt-5">
        <h3 id="tv-objectives" className="mb-2 flex items-center gap-2 text-sm font-semibold">
          Objetivos {objectives.length > 0 && <span className="font-mono text-xs font-normal text-muted">{done}/{objectives.length}</span>}
        </h3>
        {objectives.length === 0 ? (
          <p className="text-sm text-muted">Esta tarea no tiene objetivos. Añádelos con el lápiz de editar.</p>
        ) : (
          <ul className="-mx-2">
            {objectives.map((o) => (
              <li key={o.id}>
                <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-white/5 sm:py-2">
                  <input type="checkbox" className="peer sr-only" checked={o.done} onChange={() => toggle(o.id)} />
                  <span aria-hidden className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border peer-focus-visible:ring-2 peer-focus-visible:ring-violet-soft ${
                    o.done ? 'border-violet bg-violet' : 'border-white/25'}`}>
                    {o.done && <Check size={14} strokeWidth={3} className="text-white" />}
                  </span>
                  <span className={`min-w-0 text-sm leading-6 [overflow-wrap:anywhere] ${o.done ? 'text-muted line-through' : 'text-ghost'}`}>{o.text}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
      </section>

      <section aria-labelledby="tv-notes" className="mt-6 border-t border-white/5 pt-5">
        <h3 id="tv-notes" className="mb-2 flex items-center gap-2 text-sm font-semibold">
          Notas {!!notes?.length && <span className="font-mono text-xs font-normal text-muted">{notes.length}</span>}
        </h3>
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); addNote() }}>
          <label htmlFor="tv-note" className="sr-only">Nueva nota</label>
          <textarea id="tv-note" rows={2} className="input resize-y" placeholder="Escribe una nota…" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="mt-2 flex justify-end">
            <button type="submit" className="btn-primary" disabled={!pending || saving}><Plus size={16} /> {saving ? 'Guardando…' : 'Añadir nota'}</button>
          </div>
        </form>
        {notesError && <p className="mt-2 text-sm text-danger" role="alert">{notesError}</p>}
        {!!notes?.length && (
          <ul className="mt-3 flex flex-col gap-2">
            {notes.map((n) => (
              <li key={n.id} className="flex items-start gap-2 rounded-control border border-white/5 bg-obsidian py-2 pl-3 pr-1">
                <div className="min-w-0 flex-1 py-1">
                  <p className="whitespace-pre-line text-sm leading-relaxed [overflow-wrap:anywhere]">{n.content}</p>
                  <p className="mt-1 font-mono text-[11px] text-muted">{dateTime.format(new Date(n.created_at))}</p>
                </div>
                <button type="button" onClick={() => setToDelete(n)} className="btn-icon shrink-0 hover:text-danger" aria-label="Eliminar nota" title="Eliminar nota"><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog open={!!toDelete} title="Eliminar nota" message="Se eliminará esta nota. Esta acción no se puede deshacer."
        onCancel={() => setToDelete(null)} onConfirm={removeNote} />
      <UnsavedChangesDialog open={askSave} saving={saving}
        onCancel={() => setAskSave(false)} onDiscard={onClose}
        onSave={async () => { const ok = await addNote(); setAskSave(false); if (ok) onClose() }} />
    </Modal>
  )
}
