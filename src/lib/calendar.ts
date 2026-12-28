import type { CalendarEvent, NoteColor } from './types'

// Los cálculos se hacen en UTC para que el cambio de hora no altere días ni duraciones:
// las fechas y horas guardadas son locales y nunca se convierten de zona.

export type CalendarView = 'day' | 'week' | 'month'

const DAY_MIN = 24 * 60
const MIN = 60_000
const DAY = DAY_MIN * MIN

const stamp = (date: string, time?: string | null) => Date.parse(`${date}T${(time || '00:00').slice(0, 5)}:00Z`)
const dateOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const timeOf = (ms: number) => new Date(ms).toISOString().slice(11, 16)
/** "09:30:00" → 570 */
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

export const addDays = (date: string, n: number) => dateOf(stamp(date) + n * DAY)

/** Lunes de la semana de `date` */
export const startOfWeek = (date: string) => addDays(date, -((new Date(stamp(date)).getUTCDay() + 6) % 7))

export const weekDays = (date: string) => {
  const monday = startOfWeek(date)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** Semanas completas (de lunes a domingo) que cubren el mes de `date` */
export function monthWeeks(date: string) {
  const month = date.slice(0, 7)
  const weeks: string[][] = []
  for (let d = startOfWeek(`${month}-01`); d.slice(0, 7) <= month; d = addDays(d, 7)) weeks.push(weekDays(d))
  return weeks
}

/** Avanza o retrocede un día, una semana o un mes (en este caso, al día 1) */
export function step(date: string, view: CalendarView, dir: 1 | -1) {
  if (view !== 'month') return addDays(date, dir * (view === 'week' ? 7 : 1))
  const d = new Date(stamp(`${date.slice(0, 7)}-01`))
  d.setUTCMonth(d.getUTCMonth() + dir)
  return dateOf(d.getTime())
}

/** Va en la franja superior, como barra: todo el día o de 24 horas o más */
export const isBar = (e: CalendarEvent) =>
  !e.start_time || !e.end_time || stamp(e.end_date, e.end_time) - stamp(e.start_date, e.start_time) >= DAY

const byStart = (a: CalendarEvent, b: CalendarEvent) =>
  a.start_date.localeCompare(b.start_date) ||
  Number(isBar(b)) - Number(isBar(a)) ||
  (isBar(a) ? b.end_date.localeCompare(a.end_date) : 0) ||
  (a.start_time ?? '').localeCompare(b.start_time ?? '') ||
  a.created_at.localeCompare(b.created_at)

export interface Segment {
  event: CalendarEvent
  /** Índice del primer día dentro de `days` */
  start: number
  span: number
  lane: number
  /** El evento empieza antes o sigue después de `days` */
  before: boolean
  after: boolean
}

/** Reparte los eventos en filas sin que se pisen. `days` son días seguidos. */
export function layoutDays(events: CalendarEvent[], days: string[]): Segment[] {
  const first = days[0]
  const last = days[days.length - 1]
  const busyUntil: number[] = []
  // Un evento corto que pasa de medianoche se pinta solo en el día en que empieza
  return events
    .map((event) => ({ event, end: isBar(event) ? event.end_date : event.start_date }))
    .filter(({ event, end }) => event.start_date <= last && end >= first)
    .sort((a, b) => byStart(a.event, b.event))
    .map(({ event, end }) => {
      const before = event.start_date < first
      const after = end > last
      const start = before ? 0 : days.indexOf(event.start_date)
      const stop = after ? days.length - 1 : days.indexOf(end)
      let lane = busyUntil.findIndex((d) => d < start)
      if (lane < 0) lane = busyUntil.length
      busyUntil[lane] = stop
      return { event, start, span: stop - start + 1, lane, before, after }
    })
}

export interface TimedBlock {
  event: CalendarEvent
  /** Minutos desde las 00:00 */
  from: number
  to: number
  /** Columna que ocupa entre las `columns` de su grupo de eventos solapados */
  column: number
  columns: number
}

/** Un evento muy corto ocupa al menos esto, para poder leerlo y pulsarlo */
const MIN_BLOCK = 25

/** Eventos con hora de un día, repartidos en columnas cuando coinciden */
export function layoutTimed(events: CalendarEvent[], day: string): TimedBlock[] {
  const blocks = events.flatMap((event): TimedBlock[] => {
    if (isBar(event) || event.start_date > day || event.end_date < day) return []
    const startsToday = event.start_date === day
    const end = event.end_date > day ? DAY_MIN : minutes(event.end_time!)
    if (!startsToday && end === 0) return [] // termina justo a medianoche
    const from = Math.min(startsToday ? minutes(event.start_time!) : 0, DAY_MIN - MIN_BLOCK)
    return [{ event, from, to: Math.max(end, from + MIN_BLOCK), column: 0, columns: 1 }]
  }).sort((a, b) => a.from - b.from || b.to - a.to)

  let group: TimedBlock[] = []
  let ends: number[] = []
  const close = () => { for (const b of group) b.columns = ends.length; group = []; ends = [] }
  for (const b of blocks) {
    if (ends.every((end) => end <= b.from)) close()
    const free = ends.findIndex((end) => end <= b.from)
    b.column = free < 0 ? ends.length : free
    ends[b.column] = b.to
    group.push(b)
  }
  close()
  return blocks
}

// ───────────── Formulario ─────────────

export interface EventDraft {
  title: string
  description: string
  location: string
  color: NoteColor
  all_day: boolean
  start_date: string
  start_time: string
  end_date: string
  end_time: string
}

/** Evento nuevo de una hora que empieza en `minute` (minutos desde las 00:00) */
export function newDraft(date: string, minute: number, allDay = false): EventDraft {
  const start = stamp(date) + minute * MIN
  const end = start + 60 * MIN
  return {
    title: '', description: '', location: '', color: 'violet', all_day: allDay,
    start_date: date, start_time: timeOf(start), end_date: allDay ? date : dateOf(end), end_time: timeOf(end),
  }
}

export const eventToDraft = (e: CalendarEvent): EventDraft => ({
  title: e.title, description: e.description, location: e.location, color: e.color,
  all_day: !e.start_time,
  start_date: e.start_date, start_time: e.start_time?.slice(0, 5) ?? '09:00',
  end_date: e.end_date, end_time: e.end_time?.slice(0, 5) ?? '10:00',
})

/** Al mover el inicio, el fin se mueve con él y se conserva la duración */
export function moveStart(draft: EventDraft, change: Partial<Pick<EventDraft, 'start_date' | 'start_time'>>): EventDraft {
  const next = { ...draft, ...change }
  const shift = stamp(next.start_date, next.start_time) - stamp(draft.start_date, draft.start_time)
  const end = stamp(draft.end_date, draft.end_time) + shift
  // Campo a medio escribir o vacío: no hay nada que mover todavía
  if (!next.start_date || !next.start_time || Number.isNaN(end)) return next
  return { ...next, end_date: dateOf(end), end_time: timeOf(end) }
}

export function validateEvent(d: EventDraft): { field: keyof EventDraft; message: string } | null {
  if (!d.title.trim()) return { field: 'title', message: 'Escribe un título para el evento.' }
  if (!d.start_date) return { field: 'start_date', message: 'Indica la fecha de inicio.' }
  if (!d.end_date) return { field: 'end_date', message: 'Indica la fecha de fin.' }
  if (d.end_date < d.start_date) return { field: 'end_date', message: 'El fin no puede ser anterior al inicio.' }
  if (d.all_day) return null
  if (!d.start_time) return { field: 'start_time', message: 'Indica la hora de inicio.' }
  if (!d.end_time) return { field: 'end_time', message: 'Indica la hora de fin.' }
  if (stamp(d.end_date, d.end_time) < stamp(d.start_date, d.start_time)) return { field: 'end_time', message: 'El fin no puede ser anterior al inicio.' }
  return null
}

export const draftToStored = (d: EventDraft): Omit<CalendarEvent, 'id' | 'created_at'> => ({
  title: d.title.trim(), description: d.description.trim(), location: d.location.trim(), color: d.color,
  start_date: d.start_date, start_time: d.all_day ? null : d.start_time,
  end_date: d.end_date, end_time: d.all_day ? null : d.end_time,
})

// ───────────── Textos ─────────────

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-ES', { ...o, timeZone: 'UTC' })
const longDay = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const shortDay = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
const monthYear = fmt({ month: 'long', year: 'numeric' })
const weekday = fmt({ weekday: 'short' })
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const dayLabel = (date: string) => capital(longDay.format(stamp(date)))
export const weekdayLabel = (date: string) => weekday.format(stamp(date))

export function periodLabel(date: string, view: CalendarView) {
  if (view === 'day') return dayLabel(date)
  if (view === 'month') return capital(monthYear.format(stamp(date)))
  const days = weekDays(date)
  return `${shortDay.format(stamp(days[0]))} – ${shortDay.format(stamp(days[6]))}`
}

/** Cuándo es el evento, en texto */
export function eventWhen(e: CalendarEvent) {
  const from = e.start_time?.slice(0, 5)
  const to = e.end_time?.slice(0, 5)
  const single = e.start_date === e.end_date
  if (!from || !to) return single ? `${dayLabel(e.start_date)} · Todo el día` : `${shortDay.format(stamp(e.start_date))} – ${shortDay.format(stamp(e.end_date))}`
  if (single) return `${dayLabel(e.start_date)} · ${from === to ? from : `${from} – ${to}`}`
  return `${shortDay.format(stamp(e.start_date))}, ${from} – ${shortDay.format(stamp(e.end_date))}, ${to}`
}
