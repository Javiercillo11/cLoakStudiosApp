import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  closestCenter, closestCorners, DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor,
  useDroppable, useSensor, useSensors,
  type Announcements, type CollisionDetection, type DragEndEvent, type DragOverEvent, type UniqueIdentifier,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Pencil, Plus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useTable } from '../hooks/useTable'
import type { KanbanColumn, Note } from '../lib/types'
import { buildBoard, columnOf, moveTask, NO_COLUMN, sortColumns, type Board } from '../lib/kanban'
import { ProjectsHeader } from '../components/ProjectsTabs'
import { StateMessage } from '../components/StateMessage'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { TaskCard, TaskCardView } from '../components/TaskCard'
import { TaskDialog, type ProjectRef } from '../components/TaskDialog'
import { DeleteWithNameDialog } from '../components/DeleteWithNameDialog'
import { TaskView } from '../components/TaskView'
import { ColumnDialog } from '../components/ColumnDialog'

const STARTER_COLUMNS = ['Pendiente', 'En curso', 'Hecho']

function Column({ id, name, tasks, projectName, onOpen, onAdd, onEdit }: {
  id: string
  name: string
  tasks: Note[]
  projectName: (t: Note) => string | undefined
  onOpen: (t: Note) => void
  onAdd?: () => void
  onEdit?: () => void
}) {
  const { setNodeRef } = useDroppable({ id })
  return (
    <section ref={setNodeRef} aria-labelledby={`col-${id}`}
      className="flex w-[min(20rem,82vw)] shrink-0 flex-col rounded-card border border-white/5 bg-carbon/40">
      <header className="flex min-h-12 items-center gap-2 pl-4 pr-1.5">
        <h2 id={`col-${id}`} className="min-w-0 truncate text-sm font-semibold" title={name}>{name}</h2>
        <span className="font-mono text-xs text-muted">{tasks.length}</span>
        <div className="ml-auto flex shrink-0">
          {onEdit && <button type="button" onClick={onEdit} className="btn-icon" aria-label={`Editar columna ${name}`} title="Editar columna"><Pencil size={14} /></button>}
          {onAdd && <button type="button" onClick={onAdd} className="btn-icon" aria-label={`Añadir tarea en ${name}`} title="Añadir tarea"><Plus size={16} /></button>}
        </div>
      </header>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul className="relative flex max-h-[max(20rem,calc(100dvh-18rem))] min-h-24 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2 pt-0.5">
          {tasks.map((t) => <TaskCard key={t.id} task={t} projectName={projectName(t)} onOpen={() => onOpen(t)} />)}
        </ul>
      </SortableContext>
    </section>
  )
}

export function Kanban() {
  const tasks = useTable<Note>('notes')
  const cols = useTable<KanbanColumn>('kanban_columns')
  const projects = useTable<ProjectRef>('projects', 'id, client_name, business_name, created_at')

  const columns = useMemo(() => sortColumns(cols.rows), [cols.rows])
  const taskById = useMemo(() => new Map(tasks.rows.map((t) => [t.id, t])), [tasks.rows])
  const projectById = useMemo(() => new Map(projects.rows.map((p) => [p.id, p])), [projects.rows])
  const projectName = (t: Note) => {
    const p = t.project_id ? projectById.get(t.project_id) : undefined
    return p && (p.business_name?.trim() || p.client_name)
  }

  const [dialog, setDialog] = useState<{ task: Note | null; columnId: string | null } | null>(null)
  /** Tarea abierta en modo vista (el formulario de editar se abre encima) */
  const [viewId, setViewId] = useState<string | null>(null)
  const viewing = viewId ? taskById.get(viewId) : undefined
  const [columnDialog, setColumnDialog] = useState<{ column: KanbanColumn | null } | null>(null)
  const [taskToDelete, setTaskToDelete] = useState<Note | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [columnToDelete, setColumnToDelete] = useState<KanbanColumn | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [startingUp, setStartingUp] = useState(false)

  // ───────── Arrastrar ─────────
  const saved = useMemo(() => buildBoard(tasks.rows, columns), [tasks.rows, columns])
  /** Tablero provisional: mientras se arrastra y hasta que el cambio está guardado y recargado */
  const [draft, setDraft] = useState<Board | null>(null)
  const board = draft ?? saved
  const [activeId, setActiveId] = useState<string | null>(null)
  /** Número de arrastre: un guardado que termina durante otro arrastre no toca el tablero */
  const drag = useRef(0)
  /** Los guardados van en cola, para que lleguen en el orden en que se hicieron */
  const queue = useRef<Promise<void>>(Promise.resolve())

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // En táctil hay que mantener pulsado: así un gesto normal sigue desplazando el tablero
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  )

  // Manda el puntero: la columna más cercana en horizontal (vale soltar debajo o entre columnas)
  // y, dentro de ella, la tarjeta más cercana
  const collision: CollisionDetection = (args) => {
    if (!args.pointerCoordinates) return closestCorners(args)
    const { x } = args.pointerCoordinates
    let column: { id: UniqueIdentifier } | undefined
    let nearest = Infinity
    for (const { id } of args.droppableContainers) {
      const rect = id in board ? args.droppableRects.get(id) : undefined
      if (!rect) continue
      const distance = Math.max(rect.left - x, x - rect.right, 0)
      if (distance < nearest) { nearest = distance; column = { id } }
    }
    if (!column) return []
    const key = column.id
    const inside = args.droppableContainers.filter((c) => board[key].includes(String(c.id)))
    return inside.length ? closestCenter({ ...args, droppableContainers: inside }) : [column]
  }

  const isBelow = ({ active, over }: DragOverEvent) => {
    const r = active.rect.current.translated
    return !!r && !!over && r.top + r.height / 2 > over.rect.top + over.rect.height / 2
  }

  const onDragOver = (e: DragOverEvent) => {
    if (!e.over) return
    const id = String(e.active.id)
    const over = String(e.over.id)
    if (columnOf(board, id) !== columnOf(board, over)) setDraft(moveTask(board, id, over, isBelow(e)))
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null)
    if (!over) return setDraft(null)
    const id = String(active.id)
    const next = String(over.id) in board ? board : moveTask(board, id, String(over.id))
    const to = columnOf(next, id)
    if (!to) return setDraft(null)
    const from = columnOf(saved, id)
    if (from === to && next[to].join() === saved[to].join()) return setDraft(null)

    setDraft(next)
    setActionError(null)
    const current = drag.current
    queue.current = queue.current.then(async () => {
      try {
        const { error } = await supabase.rpc('kanban_place_tasks', { ids: next[to], target: to === NO_COLUMN ? null : to })
        if (error) setActionError(`No se pudo mover la tarea: ${error.message}`)
        await tasks.reload()
      } catch (err) {
        setActionError(`No se pudo mover la tarea: ${(err as Error).message}`)
      }
      if (current === drag.current) setDraft(null)
    })
  }

  const taskLabel = (id: UniqueIdentifier) => {
    const t = taskById.get(String(id))
    return t?.title || t?.content.slice(0, 60) || 'Tarea'
  }
  const place = (id?: UniqueIdentifier) => {
    const key = id === undefined ? undefined : columnOf(board, String(id))
    return key === undefined ? 'fuera del tablero' : `en ${columns.find((c) => c.id === key)?.name ?? 'Sin columna'}`
  }
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Has cogido «${taskLabel(active.id)}».`,
    onDragOver: ({ active, over }) => `«${taskLabel(active.id)}» está ${place(over?.id)}.`,
    onDragEnd: ({ active, over }) => `Has soltado «${taskLabel(active.id)}» ${place(over?.id)}.`,
    onDragCancel: ({ active }) => `Movimiento cancelado: «${taskLabel(active.id)}» vuelve a su sitio.`,
  }

  // ───────── Columnas ─────────
  const saveColumn = async (column: KanbanColumn | null, name: string, index: number) => {
    let id = column?.id
    if (!id) id = await cols.insert({ name, position: columns.length + 1 })
    else if (name !== column!.name) await cols.update(id, { name })
    const before = columns.map((c) => c.id)
    const order = before.filter((x) => x !== id)
    order.splice(index, 0, id)
    if (column && order.join() === before.join()) return
    const { error } = await supabase.rpc('kanban_order_columns', { ids: order })
    await cols.reload()
    if (error) throw new Error(error.message)
  }

  const createStarterColumns = async () => {
    setStartingUp(true)
    setActionError(null)
    const { error } = await supabase.from('kanban_columns').insert(STARTER_COLUMNS.map((name, i) => ({ name, position: i + 1 })))
    if (error) setActionError(`No se pudieron crear las columnas: ${error.message}`)
    await cols.reload()
    setStartingUp(false)
  }

  const deleteTask = async () => {
    if (!taskToDelete) return
    setDeleteError(null)
    try {
      await tasks.remove(taskToDelete.id)
      setTaskToDelete(null)
      setDialog(null)
      setViewId(null)
    } catch (err) {
      setDeleteError(`No se pudo eliminar la tarea: ${(err as Error).message}`)
    }
  }

  const deleteColumn = async () => {
    const c = columnToDelete
    setColumnToDelete(null)
    setColumnDialog(null)
    if (!c) return
    setActionError(null)
    try {
      await cols.remove(c.id)
      await tasks.reload()
    } catch (err) {
      setActionError(`No se pudo eliminar la columna: ${(err as Error).message}`)
    }
  }

  const list = (key: string) => (board[key] ?? []).flatMap((id) => taskById.get(id) ?? [])
  const activeTask = activeId ? taskById.get(activeId) : undefined
  const error = tasks.error ?? cols.error ?? projects.error
  const loading = tasks.loading || cols.loading || projects.loading
  // «Sin columna» solo aparece si tiene tareas (y no desaparece mientras se arrastra la última)
  const showLoose = board[NO_COLUMN].length > 0 || (!!activeId && saved[NO_COLUMN].length > 0)
  const deleteCount = columnToDelete ? (saved[columnToDelete.id]?.length ?? 0) : 0

  return (
    <>
      <ProjectsHeader eyebrow="Tareas y recordatorios" title="Kanban"
        action={
          <button onClick={() => setDialog({ task: null, columnId: columns[0]?.id ?? null })} className="btn-primary" disabled={loading || !!error}>
            <Plus size={16} /> Nueva tarea
          </button>
        } />
      {actionError && <p className="mb-4 text-sm text-danger" role="alert">{actionError}</p>}
      {error ? (
        <StateMessage title="No se pudo cargar el tablero" tone="error">{error}</StateMessage>
      ) : loading ? (
        <StateMessage title="Cargando…" />
      ) : (
        <>
          {columns.length === 0 && (
            <div className="mb-4">
              <StateMessage title="Crea las columnas de tu tablero">
                <p>Empieza con las habituales o crea las tuyas; luego podrás cambiarlas.</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={createStarterColumns} disabled={startingUp} className="btn-primary">
                    Usar {STARTER_COLUMNS.slice(0, -1).join(', ')} y {STARTER_COLUMNS[STARTER_COLUMNS.length - 1]}
                  </button>
                  <button type="button" onClick={() => setColumnDialog({ column: null })} className="btn-ghost"><Plus size={16} /> Nueva columna</button>
                </div>
              </StateMessage>
            </div>
          )}
          <DndContext sensors={sensors} collisionDetection={collision}
            autoScroll={{ threshold: { x: 0.1, y: 0.15 }, acceleration: 5 }}
            accessibility={{
              announcements,
              screenReaderInstructions: { draggable: 'Pulsa Intro para abrir la tarea. Pulsa Espacio para cogerla, muévela con las flechas y pulsa Espacio para soltarla o Escape para cancelar.' },
            }}
            onDragStart={({ active }) => { drag.current++; setDraft(board); setActiveId(String(active.id)) }}
            onDragOver={onDragOver} onDragEnd={onDragEnd}
            onDragCancel={() => { setActiveId(null); setDraft(null) }}>
            <div className="relative -mx-4 flex items-stretch gap-3 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
              {showLoose && (
                <Column id={NO_COLUMN} name="Sin columna" tasks={list(NO_COLUMN)} projectName={projectName}
                  onOpen={(task) => setViewId(task.id)} />
              )}
              {columns.map((c) => (
                <Column key={c.id} id={c.id} name={c.name} tasks={list(c.id)} projectName={projectName}
                  onOpen={(task) => setViewId(task.id)}
                  onAdd={() => setDialog({ task: null, columnId: c.id })}
                  onEdit={() => setColumnDialog({ column: c })} />
              ))}
              {columns.length > 0 && (
                <button type="button" onClick={() => setColumnDialog({ column: null })}
                  className="flex h-12 w-48 shrink-0 items-center justify-center gap-2 rounded-card border border-dashed border-white/15 text-sm text-muted transition-colors hover:border-white/30 hover:text-ghost">
                  <Plus size={16} /> Nueva columna
                </button>
              )}
            </div>
            {createPortal(
              <DragOverlay>{activeTask && <div className="cursor-grabbing"><TaskCardView task={activeTask} projectName={projectName(activeTask)} lifted /></div>}</DragOverlay>,
              document.body,
            )}
          </DndContext>
        </>
      )}

      {viewing && (
        <TaskView key={viewing.id} task={viewing} projectName={projectName(viewing)}
          columnName={columns.find((c) => c.id === viewing.column_id)?.name ?? 'Sin columna'}
          onObjectives={(objectives) => tasks.update(viewing.id, { objectives })}
          onEdit={() => setDialog({ task: viewing, columnId: null })}
          onDelete={() => setTaskToDelete(viewing)}
          onClose={() => setViewId(null)} />
      )}
      {dialog && (
        <TaskDialog task={dialog.task} columnId={dialog.columnId} columns={columns} projects={projects.rows}
          onClose={() => setDialog(null)}
          onDelete={() => setTaskToDelete(dialog.task)}
          onSave={async (v) => { if (dialog.task) await tasks.update(dialog.task.id, v); else await tasks.insert(v) }} />
      )}
      {columnDialog && (
        <ColumnDialog column={columnDialog.column} columns={columns}
          onClose={() => setColumnDialog(null)}
          onDelete={() => setColumnToDelete(columnDialog.column)}
          onSave={(name, index) => saveColumn(columnDialog.column, name, index)} />
      )}
      <DeleteWithNameDialog kind="la tarea" name={taskToDelete ? taskLabel(taskToDelete.id) : null} error={deleteError}
        details="sus objetivos y sus notas"
        onCancel={() => { setTaskToDelete(null); setDeleteError(null) }} onConfirm={deleteTask} />
      <ConfirmDialog open={!!columnToDelete} title="Eliminar columna"
        message={`Se eliminará la columna «${columnToDelete?.name ?? ''}».${
          deleteCount === 0 ? '' : deleteCount === 1 ? ' Su tarea no se borra: pasará a «Sin columna».' : ` Sus ${deleteCount} tareas no se borran: pasarán a «Sin columna».`}`}
        onCancel={() => setColumnToDelete(null)} onConfirm={deleteColumn} />
    </>
  )
}
