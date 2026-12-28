import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Clock, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { useTable } from '../hooks/useTable'
import type { CalendarEvent } from '../lib/types'
import { isoDay } from '../lib/admin'
import { NOTE_COLORS } from '../lib/noteColors'
import { eventToDraft, eventWhen, newDraft, periodLabel, step, weekDays, type CalendarView, type EventDraft } from '../lib/calendar'
import { AdminHeader } from '../components/AdminTabs'
import { CalendarMonth } from '../components/CalendarMonth'
import { CalendarTimeGrid } from '../components/CalendarTimeGrid'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EventDialog } from '../components/EventDialog'
import { Modal } from '../components/Modal'
import { StateMessage } from '../components/StateMessage'

const VIEWS: { value: CalendarView; label: string }[] = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
]
const STEP_LABEL: Record<CalendarView, [string, string]> = {
  day: ['Día anterior', 'Día siguiente'],
  week: ['Semana anterior', 'Semana siguiente'],
  month: ['Mes anterior', 'Mes siguiente'],
}

/** La última vista usada se recuerda en este dispositivo */
const VIEW_KEY = 'cloak-calendar-view'
function savedView(): CalendarView {
  try {
    const v = localStorage.getItem(VIEW_KEY)
    return VIEWS.find((x) => x.value === v)?.value ?? 'month'
  } catch { return 'month' }
}

/** Hora actual, al minuto */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])
  return now
}

export function Calendar() {
  const { rows, loading, error, insert, update, remove } = useTable<CalendarEvent>('calendar_events')
  const now = useNow()
  const today = isoDay(now)
  const [view, setView] = useState(savedView)
  const [date, setDate] = useState(today)
  const [viewing, setViewing] = useState<CalendarEvent | null>(null)
  const [dialog, setDialog] = useState<{ event: CalendarEvent | null; draft: EventDraft } | null>(null)
  const [toDelete, setToDelete] = useState<CalendarEvent | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const changeView = (v: CalendarView) => {
    setView(v)
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* sin almacenamiento */ }
  }
  const openDay = (day: string) => { setDate(day); changeView('day') }

  /** Hora propuesta: la siguiente en punto si es hoy; si no, las 9:00 */
  const create = (day: string, minute = day === today ? Math.min(23, now.getHours() + 1) * 60 : 9 * 60) =>
    setDialog({ event: null, draft: newDraft(day, minute) })

  const confirmDelete = async () => {
    const e = toDelete
    setToDelete(null)
    if (!e) return
    setActionError(null)
    setViewing(null)
    try {
      await remove(e.id)
    } catch (err) {
      setActionError(`No se pudo eliminar el evento: ${(err as Error).message}`)
    }
  }

  return (
    <>
      <AdminHeader eyebrow="Eventos y citas" title="Calendario"
        action={
          <button type="button" onClick={() => create(date)} className="btn-primary" disabled={loading || !!error}>
            <Plus size={16} /> Nuevo evento
          </button>
        } />
      {actionError && <p className="mb-4 text-sm text-danger" role="alert">{actionError}</p>}
      {error ? (
        <StateMessage title="No se pudo cargar el calendario" tone="error">{error}</StateMessage>
      ) : loading ? (
        <StateMessage title="Cargando…" />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex items-center">
              <button type="button" className="btn-icon -ml-2" aria-label={STEP_LABEL[view][0]} title={STEP_LABEL[view][0]} onClick={() => setDate(step(date, view, -1))}><ChevronLeft size={18} /></button>
              <button type="button" className="btn-icon" aria-label={STEP_LABEL[view][1]} title={STEP_LABEL[view][1]} onClick={() => setDate(step(date, view, 1))}><ChevronRight size={18} /></button>
            </div>
            <h2 className="min-w-0 flex-1 text-lg font-semibold sm:text-xl" aria-live="polite">{periodLabel(date, view)}</h2>
            <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
              <button type="button" onClick={() => setDate(today)} className="btn-ghost min-h-9 border border-white/10 px-3">Hoy</button>
              <div className="flex rounded-control border border-white/10 bg-carbon p-1" role="group" aria-label="Vista">
                {VIEWS.map((v) => (
                  <button key={v.value} type="button" aria-pressed={view === v.value} onClick={() => changeView(v.value)}
                    className={`min-h-8 rounded-lg px-3 text-sm transition-colors ${view === v.value ? 'bg-violet/15 text-ghost' : 'text-muted hover:bg-white/5 hover:text-ghost'}`}>
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {view === 'month' ? (
            <CalendarMonth date={date} today={today} events={rows} onOpen={setViewing} onCreate={create} onDay={openDay} />
          ) : (
            <CalendarTimeGrid key={view} days={view === 'week' ? weekDays(date) : [date]} today={today} minute={now.getHours() * 60 + now.getMinutes()}
              events={rows} onOpen={setViewing} onDay={openDay}
              onCreate={(day, minute) => (minute === undefined ? setDialog({ event: null, draft: newDraft(day, 9 * 60, true) }) : create(day, minute))} />
          )}
        </>
      )}

      {viewing && (
        <Modal open size="sm" title={viewing.title} onClose={() => setViewing(null)}
          actions={
            <>
              <button type="button" onClick={() => setToDelete(viewing)} className="btn-icon hover:text-danger" aria-label="Eliminar evento" title="Eliminar evento"><Trash2 size={17} /></button>
              <button type="button" onClick={() => { setDialog({ event: viewing, draft: eventToDraft(viewing) }); setViewing(null) }}
                className="btn-icon" aria-label="Editar evento" title="Editar evento"><Pencil size={17} /></button>
            </>
          }>
          <div className="flex flex-col gap-3 text-sm">
            <p className="flex items-start gap-2.5">
              <Clock size={16} className="mt-0.5 shrink-0 text-violet-soft" aria-hidden />
              <span className="min-w-0 flex-1">{eventWhen(viewing)}</span>
              <span className={`mt-1 h-3 w-3 shrink-0 rounded-full ${(NOTE_COLORS[viewing.color] ?? NOTE_COLORS.violet).swatch}`} aria-hidden />
            </p>
            {viewing.location && (
              <p className="flex items-start gap-2.5">
                <MapPin size={16} className="mt-0.5 shrink-0 text-violet-soft" aria-hidden />
                <span className="min-w-0 [overflow-wrap:anywhere]">{viewing.location}</span>
              </p>
            )}
            {viewing.description && <p className="whitespace-pre-line border-t border-white/5 pt-3 text-muted [overflow-wrap:anywhere]">{viewing.description}</p>}
          </div>
        </Modal>
      )}
      {dialog && (
        <EventDialog isNew={!dialog.event} initial={dialog.draft} onClose={() => setDialog(null)}
          onSave={async (v) => {
            if (dialog.event) await update(dialog.event.id, v)
            else await insert(v)
            if (v.start_date) setDate(v.start_date) // que se vea donde ha quedado
          }} />
      )}
      <ConfirmDialog open={!!toDelete} title="Eliminar evento" message={`Se eliminará «${toDelete?.title ?? ''}». No se puede deshacer.`}
        onCancel={() => setToDelete(null)} onConfirm={confirmDelete} />
    </>
  )
}
