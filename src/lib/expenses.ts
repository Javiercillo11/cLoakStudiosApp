import { isoDay, trend } from './admin'
import { parseHundredths } from './milestones'
import type { Expense } from './types'

/** Gasto mientras se edita: cantidad y precio son el texto que escribe el usuario */
export type ExpenseDraft = { name: string; store: string; quantity: string; unit_price: string }

export const EMPTY_EXPENSE: ExpenseDraft = { name: '', store: '', quantity: '1', unit_price: '' }

export const expenseToDraft = (e: Expense): ExpenseDraft => ({
  name: e.name, store: e.store,
  quantity: String(Number(e.quantity)).replace('.', ','),
  unit_price: String(Number(e.unit_price)).replace('.', ','),
})

const MAX = 9_999_999_999 // numeric(10,2) en centésimas

/** Primer error del formulario, o null si se puede guardar */
export function validateExpense(d: ExpenseDraft): { field: keyof ExpenseDraft; message: string } | null {
  if (!d.name.trim()) return { field: 'name', message: 'Indica el nombre del gasto.' }
  const q = parseHundredths(d.quantity)
  if (q === null || q <= 0 || q > MAX) return { field: 'quantity', message: 'La cantidad debe ser un número mayor que 0 (máx. 2 decimales).' }
  const p = parseHundredths(d.unit_price)
  if (!d.unit_price.trim()) return { field: 'unit_price', message: 'Indica el precio.' }
  if (p === null || p < 0 || p > MAX) return { field: 'unit_price', message: 'El precio debe ser un número positivo (máx. 2 decimales).' }
  return null
}

/** Valores para guardar. Solo llamar tras validar. */
export const expenseToStored = (d: ExpenseDraft) => ({
  name: d.name.trim(), store: d.store.trim(),
  quantity: (parseHundredths(d.quantity) ?? 0) / 100,
  unit_price: (parseHundredths(d.unit_price) ?? 0) / 100,
})

/** Importe en céntimos: el precio escrito, sin multiplicar por la cantidad */
const priceCents = (e: Pick<Expense, 'unit_price'>) => Math.round(Number(e.unit_price) * 100)

const monthFmt = new Intl.DateTimeFormat('es-ES', { month: 'short' })
const monthYearFmt = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' })

/** Resumen de la cabecera de Gastos (importes en euros) */
export function expenseStats(rows: Expense[], today = new Date()) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - 11 + i, 1)
    return { key: isoDay(d).slice(0, 7), label: monthFmt.format(d), title: monthYearFmt.format(d), total: 0 }
  })
  const byMonth = new Map<string, number>()
  const byStore = new Map<string, { name: string; cents: number }>()
  let all = 0
  for (const e of rows) {
    const c = priceCents(e)
    all += c
    const month = e.spent_on.slice(0, 7)
    byMonth.set(month, (byMonth.get(month) ?? 0) + c)
    const name = e.store.trim()
    if (name) {
      // «Amazon» y «amazon» son la misma tienda
      const key = name.toLocaleLowerCase('es')
      const s = byStore.get(key) ?? { name, cents: 0 }
      s.cents += c
      byStore.set(key, s)
    }
  }
  for (const m of months) m.total = (byMonth.get(m.key) ?? 0) / 100
  const top = [...byStore.values()].sort((a, b) => b.cents - a.cents)[0]
  const month = months[11].total
  const prevMonth = months[10].total
  return {
    total: all / 100, month, prevMonth, change: trend(month, prevMonth), count: rows.length, months,
    topStore: top ? { name: top.name, total: top.cents / 100 } : null,
  }
}
