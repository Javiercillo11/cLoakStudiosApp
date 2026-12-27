import type { KanbanColumn, Note, Priority } from './types'

export const PRIORITIES: Priority[] = ['baja', 'media', 'alta', 'urgente']

export const PRIORITY: Record<Priority, { label: string; chip: string }> = {
  baja: { label: 'Baja', chip: 'bg-white/10 text-muted' },
  media: { label: 'Media', chip: 'bg-sky-400/15 text-sky-300' },
  alta: { label: 'Alta', chip: 'bg-amber-400/15 text-amber-300' },
  urgente: { label: 'Urgente', chip: 'bg-danger/20 text-danger' },
}

/** Clave de las tareas sin columna dentro del tablero */
export const NO_COLUMN = 'none'

/** Ids de las tareas de cada columna, en orden */
export type Board = Record<string, string[]>

export const sortColumns = (columns: KanbanColumn[]) =>
  [...columns].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))

export function buildBoard(tasks: Note[], columns: KanbanColumn[]): Board {
  const board: Board = { [NO_COLUMN]: [] }
  for (const c of columns) board[c.id] = []
  // A igual posición (tareas nuevas, 0), la más reciente primero
  const sorted = [...tasks].sort((a, b) => a.position - b.position || b.created_at.localeCompare(a.created_at))
  for (const t of sorted) (board[t.column_id ?? NO_COLUMN] ?? board[NO_COLUMN]).push(t.id)
  return board
}

/** Columna a la que pertenece un id, sea de tarea o de la propia columna */
export const columnOf = (board: Board, id: string) =>
  id in board ? id : Object.keys(board).find((k) => board[k].includes(id))

/**
 * Lleva una tarea al sitio que ocupa `overId` (otra tarea, o una columna: al final).
 * `after`: al entrar en otra columna, colocarla detrás de `overId` en vez de delante.
 */
export function moveTask(board: Board, id: string, overId: string, after = false): Board {
  const from = columnOf(board, id)
  const to = columnOf(board, overId)
  if (!from || !to || id === overId) return board
  const overIndex = board[to].indexOf(overId)
  const target = board[to].filter((x) => x !== id)
  const index = overIndex < 0 ? target.length : from === to ? overIndex : overIndex + (after ? 1 : 0)
  target.splice(index, 0, id)
  return { ...board, [from]: board[from].filter((x) => x !== id), [to]: target }
}

/** Fecha local de hoy en formato YYYY-MM-DD */
export function today(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
