import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Briefcase, CalendarCheck, CalendarPlus, CircleAlert, ListChecks } from 'lucide-react'
import type { Note, Priority } from '../lib/types'
import { NOTE_COLORS } from '../lib/noteColors'
import { PRIORITY, today } from '../lib/kanban'
import { formatDate } from '../lib/format'

export function PriorityChip({ priority }: { priority: Priority }) {
  const p = PRIORITY[priority] ?? PRIORITY.media
  return (
    <span className={`flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${p.chip}`}>
      {priority === 'urgente' && <CircleAlert size={12} strokeWidth={2.5} aria-hidden />}{p.label}
    </span>
  )
}

/** Aspecto de la tarjeta (también la copia que sigue al puntero al arrastrar) */
export function TaskCardView({ task, projectName, lifted = false }: { task: Note; projectName?: string; lifted?: boolean }) {
  const objectives = task.objectives ?? []
  const overdue = !!task.due_date && task.due_date < today()
  const title = task.title || task.content.trim() || 'Tarea vacía'
  return (
    // Fondo opaco debajo del color: la copia arrastrada no deja ver lo que tapa
    <div className={`rounded-control bg-carbon ${lifted ? 'shadow-2xl shadow-black/60' : ''}`}>
      <div className={`rounded-control border p-3 ${(NOTE_COLORS[task.color] ?? NOTE_COLORS.violet).card}`}>
        <div className="mb-2 flex items-center gap-2">
          <PriorityChip priority={task.priority} />
          {projectName && (
            <span className="flex min-w-0 items-center gap-1 text-xs text-ghost/80" title={projectName}>
              <Briefcase size={12} className="shrink-0 text-violet-soft" aria-hidden />
              <span className="truncate">{projectName}</span>
            </span>
          )}
        </div>
        <p className="line-clamp-4 text-sm font-medium leading-snug text-ghost [overflow-wrap:anywhere]">{title}</p>
        {task.title && task.content.trim() && (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">{task.content}</p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted">
          <span className="flex items-center gap-1" title="Fecha de creación">
            <CalendarPlus size={12} aria-hidden /><span className="sr-only">Creada:</span>{formatDate(task.created_at)}
          </span>
          {task.due_date && (
            <span className={`flex items-center gap-1 ${overdue ? 'text-danger' : 'text-ghost/80'}`} title={overdue ? 'Fecha fin (pasada)' : 'Fecha fin'}>
              <CalendarCheck size={12} aria-hidden /><span className="sr-only">{overdue ? 'Fin (pasada):' : 'Fin:'}</span>{formatDate(task.due_date)}
            </span>
          )}
          {objectives.length > 0 && (
            <span className="flex items-center gap-1" title="Objetivos cumplidos">
              <ListChecks size={12} aria-hidden /><span className="sr-only">Objetivos:</span>{objectives.filter((o) => o.done).length}/{objectives.length}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

/** Tarjeta arrastrable: clic o Intro la abre; Espacio la coge para moverla con las flechas. */
export function TaskCard({ task, projectName, onOpen }: { task: Note; projectName?: string; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })
  return (
    <li>
      <div ref={setNodeRef} {...attributes} {...listeners} aria-roledescription="tarjeta arrastrable"
        onClick={onOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !isDragging) { e.preventDefault(); onOpen() }
          else listeners?.onKeyDown?.(e)
        }}
        style={{ transform: CSS.Translate.toString(transform), transition }}
        className={`cursor-pointer touch-manipulation select-none rounded-control transition-[filter] [-webkit-touch-callout:none] hover:brightness-125 ${isDragging ? 'opacity-30' : ''}`}>
        <TaskCardView task={task} projectName={projectName} />
      </div>
    </li>
  )
}
