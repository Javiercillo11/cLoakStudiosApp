import { describe, expect, it } from 'vitest'
import { EMPTY_EXPENSE, expenseStats, expenseToStored, validateExpense } from './expenses'
import type { Expense } from './types'

const exp = (spent_on: string, store: string, quantity: number, unit_price: number): Expense =>
  ({ id: spent_on + store, name: 'x', store, quantity, unit_price, spent_on, created_at: `${spent_on}T10:00:00Z` })

describe('gastos', () => {
  it('valida y convierte lo escrito con coma', () => {
    const d = { ...EMPTY_EXPENSE, name: ' Etiquetas ', quantity: '10', unit_price: '0,35' }
    expect(validateExpense(d)).toBeNull()
    expect(expenseToStored(d)).toEqual({ name: 'Etiquetas', store: '', quantity: 10, unit_price: 0.35 })
    expect(validateExpense({ ...d, name: ' ' })?.field).toBe('name')
    expect(validateExpense({ ...d, quantity: '0' })?.field).toBe('quantity')
    expect(validateExpense({ ...d, unit_price: '' })?.field).toBe('unit_price')
    expect(validateExpense({ ...d, unit_price: 'abc' })?.field).toBe('unit_price')
  })
  it('resume por mes y por tienda, sin multiplicar por la cantidad', () => {
    const s = expenseStats([
      exp('2027-01-05', 'Amazon', 1, 30), exp('2026-12-20', 'amazon', 2, 20), exp('2026-12-01', 'Imprenta', 1, 45),
      exp('2025-01-01', '', 1, 100),
    ], new Date(2027, 0, 15))
    expect(s).toMatchObject({ total: 195, month: 30, prevMonth: 65, change: -54, count: 4, topStore: { name: 'Amazon', total: 50 } })
    expect(s.months).toHaveLength(12)
    expect(s.months[0].key).toBe('2026-02')
  })
  it('sin gastos', () => {
    expect(expenseStats([])).toMatchObject({ total: 0, count: 0, topStore: null, change: null })
  })
})
