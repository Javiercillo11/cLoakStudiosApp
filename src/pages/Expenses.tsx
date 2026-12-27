import { useMemo, useState, type FormEvent } from 'react'
import type React from 'react'
import { Pencil, Plus, Receipt, Trash2 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTable } from '../hooks/useTable'
import type { Expense } from '../lib/types'
import { EMPTY_EXPENSE, expenseStats, expenseToDraft, expenseToStored, validateExpense, type ExpenseDraft } from '../lib/expenses'
import { isoDay } from '../lib/admin'
import { formatDate, formatEUR } from '../lib/format'
import { AdminHeader } from '../components/AdminTabs'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Kpi } from '../components/Kpi'
import { Modal } from '../components/Modal'
import { StateMessage } from '../components/StateMessage'

const qty = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })

/** Campos comunes del alta y de la edición. `prefix` distingue los id. */
function Fields({ prefix, draft, onChange, invalid, stores }: {
  prefix: string; draft: ExpenseDraft; onChange: (d: ExpenseDraft) => void; invalid?: keyof ExpenseDraft; stores: string[]
}) {
  const field = (key: keyof ExpenseDraft, label: string, className: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className={className}>
      <label className="label" htmlFor={`${prefix}-${key}`}>{label}</label>
      <input id={`${prefix}-${key}`} {...props} className={`input ${props.inputMode ? 'font-mono' : ''}`} value={draft[key]}
        aria-invalid={invalid === key || undefined} onChange={(e) => onChange({ ...draft, [key]: e.target.value })} />
    </div>
  )
  return (
    <>
      {field('name', 'Nombre', 'col-span-2', { maxLength: 200, placeholder: 'Etiquetas NFC' })}
      {field('store', 'Tienda', 'col-span-2 md:col-span-1', { maxLength: 200, list: `${prefix}-stores`, placeholder: 'Amazon' })}
      {field('quantity', 'Cantidad', '', { inputMode: 'decimal' })}
      {field('unit_price', 'Precio (€)', '', { inputMode: 'decimal', placeholder: '0,00' })}
      <datalist id={`${prefix}-stores`}>{stores.map((s) => <option key={s} value={s} />)}</datalist>
    </>
  )
}

export function Expenses() {
  const { rows, loading, error, insert, update, remove } = useTable<Expense>('expenses')
  const [draft, setDraft] = useState<ExpenseDraft>(EMPTY_EXPENSE)
  const [addError, setAddError] = useState<{ field?: keyof ExpenseDraft; message: string } | null>(null)
  const [editing, setEditing] = useState<{ expense: Expense; draft: ExpenseDraft; spent_on: string } | null>(null)
  const [editError, setEditError] = useState<{ field?: keyof ExpenseDraft; message: string } | null>(null)
  const [toDelete, setToDelete] = useState<Expense | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const stats = useMemo(() => expenseStats(rows), [rows])
  const sorted = useMemo(() => [...rows].sort((a, b) =>
    b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at)), [rows])
  const stores = useMemo(() => [...new Set(rows.map((r) => r.store.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [rows])

  const add = async (e: FormEvent) => {
    e.preventDefault()
    const bad = validateExpense(draft)
    setAddError(bad)
    if (bad) return document.getElementById(`x-new-${bad.field}`)?.focus()
    setSaving(true)
    try {
      await insert({ ...expenseToStored(draft), spent_on: isoDay(new Date()) })
      setDraft(EMPTY_EXPENSE)
      document.getElementById('x-new-name')?.focus()
    } catch (err) {
      setAddError({ message: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const openEdit = (expense: Expense) => {
    setEditError(null)
    setEditing({ expense, draft: expenseToDraft(expense), spent_on: expense.spent_on })
  }

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!editing) return
    const bad = validateExpense(editing.draft)
    setEditError(bad)
    if (bad) return document.getElementById(`x-edit-${bad.field}`)?.focus()
    if (!editing.spent_on) return setEditError({ message: 'Indica la fecha.' })
    setSaving(true)
    try {
      await update(editing.expense.id, { ...expenseToStored(editing.draft), spent_on: editing.spent_on })
      setEditing(null)
    } catch (err) {
      setEditError({ message: (err as Error).message })
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!toDelete) return
    try {
      await remove(toDelete.id)
      setActionError(null)
    } catch (err) {
      setActionError((err as Error).message)
    }
    setToDelete(null)
  }

  const actions = (x: Expense) => (
    <span className="flex justify-end gap-1">
      <button type="button" onClick={() => openEdit(x)} className="btn-icon" aria-label={`Editar ${x.name}`}><Pencil size={16} /></button>
      <button type="button" onClick={() => setToDelete(x)} className="btn-icon hover:text-danger" aria-label={`Eliminar ${x.name}`}><Trash2 size={16} /></button>
    </span>
  )

  return (
    <>
      <AdminHeader eyebrow="Panel de control" title="Gastos" />
      {error ? (
        <StateMessage title="No se pudieron cargar los gastos" tone="error">
          {error}
          {/expenses|schema cache|does not exist/i.test(error) && (
            <p className="mt-2">Falta ejecutar la migración <code>supabase/migrations/015_expenses_materials.sql</code> en Supabase.</p>
          )}
        </StateMessage>
      ) : loading ? (
        <StateMessage title="Cargando…" />
      ) : (
        <div className="flex flex-col gap-4 sm:gap-6">
          <section className="card grid gap-5 p-4 sm:p-5 lg:grid-cols-2" aria-label="Resumen de gastos">
            <div className="grid grid-cols-2 content-start gap-3">
              <Kpi label="Total" value={formatEUR(stats.total)} />
              <Kpi label="Este mes" value={formatEUR(stats.month)}
                hint={stats.change === null ? undefined : `${stats.change > 0 ? '+' : ''}${stats.change} % frente al mes anterior`} />
              <Kpi label="Registros" value={String(stats.count)} />
              <Kpi label="Más gasto en" value={stats.topStore?.name ?? '—'} hint={stats.topStore ? formatEUR(stats.topStore.total) : undefined} />
            </div>
            <div className="min-w-0">
              <h2 className="eyebrow mb-3">Últimos 12 meses</h2>
              <div className="h-44" role="img"
                aria-label={`Gasto por mes: ${stats.months.filter((m) => m.total).map((m) => `${m.title} ${formatEUR(m.total)}`).join(', ') || 'sin gastos'}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.months} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="key" tickFormatter={(k) => stats.months.find((m) => m.key === k)?.label ?? ''} tickLine={false} axisLine={false}
                      interval="preserveStartEnd" minTickGap={6} tick={{ fill: '#A1A1AA', fontSize: 11 }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fill: '#A1A1AA', fontSize: 11 }} />
                    <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} formatter={(v) => formatEUR(Number(v))}
                      labelFormatter={(k) => stats.months.find((m) => m.key === k)?.title ?? ''}
                      contentStyle={{ background: '#18181B', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, color: '#F4F4F5' }}
                      labelStyle={{ color: '#A1A1AA' }} itemStyle={{ color: '#F4F4F5' }} />
                    <Bar dataKey="total" name="Gasto" fill="#8B5CF6" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          <section className="card" aria-label="Registro de gastos">
            <form onSubmit={add} noValidate className="border-b border-white/5 p-4">
              <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-[repeat(2,minmax(0,1fr))_minmax(0,1fr)_7rem_8rem_auto]">
                <Fields prefix="x-new" draft={draft} onChange={setDraft} invalid={addError?.field} stores={stores} />
                <button type="submit" className="btn-primary col-span-2 md:col-span-1" disabled={saving}><Plus size={16} /> Añadir</button>
              </div>
              {addError && <p className="mt-3 text-sm text-danger" role="alert">{addError.message}</p>}
              {actionError && <p className="mt-3 text-sm text-danger" role="alert">{actionError}</p>}
            </form>

            {sorted.length === 0 ? (
              <p className="flex items-center gap-2 p-5 text-sm text-muted"><Receipt size={16} /> Aún no hay gastos. Añade el primero arriba; la fecha se pone sola.</p>
            ) : (
              <>
                <ul className="divide-y divide-white/5 md:hidden">
                  {sorted.map((x) => (
                    <li key={x.id} className="p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium [overflow-wrap:anywhere]">{x.name}</p>
                          {x.store && <p className="text-sm text-muted [overflow-wrap:anywhere]">{x.store}</p>}
                        </div>
                        <span className="shrink-0 font-mono text-sm text-violet-soft">{formatEUR(Number(x.unit_price))}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-muted">{formatDate(x.spent_on)} · Cantidad: {qty.format(Number(x.quantity))}</span>
                        {actions(x)}
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-white/5">
                        {['Nombre', 'Tienda', 'Fecha', 'Cantidad', 'Precio'].map((h, i) => (
                          <th key={h} scope="col" className={`eyebrow whitespace-nowrap px-4 py-3 font-normal ${i > 2 ? 'text-right' : ''}`}>{h}</th>
                        ))}
                        <th scope="col"><span className="sr-only">Acciones</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {sorted.map((x) => (
                        <tr key={x.id} className="border-b border-white/5 last:border-0 hover:bg-white/[0.03]">
                          <td className="px-4 py-2 font-medium [overflow-wrap:anywhere]">{x.name}</td>
                          <td className="px-4 py-2 text-muted [overflow-wrap:anywhere]">{x.store || '—'}</td>
                          <td className="whitespace-nowrap px-4 py-2 font-mono text-xs text-muted">{formatDate(x.spent_on)}</td>
                          <td className="whitespace-nowrap px-4 py-2 text-right font-mono">{qty.format(Number(x.quantity))}</td>
                          <td className="whitespace-nowrap px-4 py-2 text-right font-mono text-violet-soft">{formatEUR(Number(x.unit_price))}</td>
                          <td className="px-4 py-2">{actions(x)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      <Modal open={!!editing} size="sm" title="Editar gasto" onClose={() => setEditing(null)}>
        {editing && (
          <form onSubmit={saveEdit} noValidate>
            <div className="grid grid-cols-2 gap-4">
              <Fields prefix="x-edit" draft={editing.draft} onChange={(d) => setEditing({ ...editing, draft: d })} invalid={editError?.field} stores={stores} />
              <div>
                <label className="label" htmlFor="x-edit-date">Fecha</label>
                <input id="x-edit-date" type="date" className="input font-mono" value={editing.spent_on}
                  onChange={(e) => setEditing({ ...editing, spent_on: e.target.value })} />
              </div>
            </div>
            {editError && <p className="mt-4 text-sm text-danger" role="alert">{editError.message}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="btn-ghost flex-1 sm:flex-none">Cancelar</button>
              <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={saving}>Guardar</button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog open={!!toDelete} title="Eliminar gasto"
        message={`¿Eliminar "${toDelete?.name}"? Esta acción no se puede deshacer.`}
        onCancel={() => setToDelete(null)} onConfirm={confirmDelete} />
    </>
  )
}
