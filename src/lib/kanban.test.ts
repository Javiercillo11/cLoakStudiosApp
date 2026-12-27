import { describe, expect, it } from 'vitest'
import { buildBoard, columnOf, moveTask, NO_COLUMN, sortColumns, today } from './kanban'
import type { KanbanColumn, Note } from './types'

const col = (id: string, position: number): KanbanColumn => ({ id, name: id, position, created_at: '2026-01-01' })
const task = (id: string, column_id: string | null, position = 0, created_at = '2026-01-01') =>
  ({ id, column_id, position, created_at }) as Note

describe('buildBoard', () => {
  it('ordena por posición y, a igualdad, la más reciente primero', () => {
    const b = buildBoard([task('b', 'x', 2), task('a', 'x', 1), task('old', 'x', 0, '2026-01-01'), task('new', 'x', 0, '2026-02-01')], [col('x', 1)])
    expect(b.x).toEqual(['new', 'old', 'a', 'b'])
  })
  it('deja sin columna las tareas sin ella o con una que ya no existe', () => {
    const b = buildBoard([task('a', null, 1), task('b', 'borrada', 2)], [col('x', 1)])
    expect(b).toEqual({ [NO_COLUMN]: ['a', 'b'], x: [] })
  })
})

describe('moveTask', () => {
  const board = { [NO_COLUMN]: [], x: ['a', 'b', 'c'], y: ['d', 'e'] }
  it('reordena dentro de la columna en ambos sentidos', () => {
    expect(moveTask(board, 'a', 'c').x).toEqual(['b', 'c', 'a'])
    expect(moveTask(board, 'c', 'a').x).toEqual(['c', 'a', 'b'])
  })
  it('pasa a otra columna delante o detrás de una tarea', () => {
    expect(moveTask(board, 'a', 'e')).toMatchObject({ x: ['b', 'c'], y: ['d', 'a', 'e'] })
    expect(moveTask(board, 'a', 'e', true).y).toEqual(['d', 'e', 'a'])
  })
  it('sobre una columna, va al final', () => {
    expect(moveTask(board, 'a', 'y').y).toEqual(['d', 'e', 'a'])
    expect(moveTask(board, 'a', NO_COLUMN)[NO_COLUMN]).toEqual(['a'])
  })
  it('no cambia nada sobre sí misma o con un destino desconocido', () => {
    expect(moveTask(board, 'a', 'a')).toBe(board)
    expect(moveTask(board, 'a', 'zzz')).toBe(board)
  })
})

it('columnOf reconoce tareas y columnas', () => {
  expect(columnOf({ x: ['a'] }, 'a')).toBe('x')
  expect(columnOf({ x: ['a'] }, 'x')).toBe('x')
  expect(columnOf({ x: ['a'] }, 'n')).toBeUndefined()
})

it('sortColumns ordena por posición', () => {
  expect(sortColumns([col('b', 2), col('a', 1)]).map((c) => c.id)).toEqual(['a', 'b'])
})

it('today usa la fecha local', () => {
  expect(today(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05')
})
