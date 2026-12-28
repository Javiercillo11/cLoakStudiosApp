import type { CalendarEvent } from '../lib/types'
import { NOTE_COLORS } from '../lib/noteColors'
import { dayLabel, eventWhen, isBar, layoutDays, monthWeeks, weekdayLabel, type Segment } from '../lib/calendar'

/** Eventos visibles por día; el resto se resume en «+N» */
const LANES = 3

/** Evento en una fila: barra si dura todo el día o varios, punto y hora si no */
export function EventChip({ segment: { event, start, span, lane, before, after }, row, onOpen }: {
  segment: Segment; row: number; onOpen: (e: CalendarEvent) => void
}) {
  const color = NOTE_COLORS[event.color] ?? NOTE_COLORS.violet
  const bar = isBar(event)
  return (
    <button type="button" onClick={() => onOpen(event)} title={event.title} aria-label={`${event.title}. ${eventWhen(event)}`}
      style={{ gridColumn: `${start + 1} / span ${span}`, gridRow: row + lane }}
      className={`z-[1] mb-0.5 flex min-w-0 items-center gap-1 overflow-hidden border px-1 text-left text-[11px] leading-none transition-colors sm:px-1.5 sm:text-xs ${
        bar ? `${color.card} hover:brightness-125` : 'border-transparent hover:bg-white/10'} ${
        before ? 'rounded-l-none border-l-0' : 'ml-0.5 rounded-l-md'} ${after ? 'rounded-r-none border-r-0' : 'mr-0.5 rounded-r-md'}`}>
      {!bar && <span className={`h-3 w-0.5 shrink-0 rounded-full sm:h-1.5 sm:w-1.5 ${color.swatch}`} aria-hidden />}
      {!bar && <span className="hidden shrink-0 font-mono text-[11px] text-muted sm:inline">{event.start_time?.slice(0, 5)}</span>}
      <span className="truncate py-0.5">{event.title}</span>
    </button>
  )
}

export function CalendarMonth({ date, today, events, onOpen, onCreate, onDay }: {
  date: string; today: string; events: CalendarEvent[]
  onOpen: (e: CalendarEvent) => void; onCreate: (day: string) => void; onDay: (day: string) => void
}) {
  const weeks = monthWeeks(date)
  return (
    <div className="card overflow-hidden">
      <div className="grid grid-cols-7 border-b border-white/5" aria-hidden>
        {weeks[0].map((d) => <span key={d} className="eyebrow py-2 text-center !tracking-wider">{weekdayLabel(d)}</span>)}
      </div>
      {weeks.map((days) => {
        const segments = layoutDays(events, days)
        return (
          <div key={days[0]} className="grid grid-cols-7 border-b border-white/5 last:border-b-0"
            style={{ gridTemplateRows: `2.25rem repeat(${LANES}, 1.5rem) 1.75rem` }}>
            {days.map((d, i) => {
              const hidden = segments.filter((s) => s.lane >= LANES && s.start <= i && i < s.start + s.span).length
              const outside = d.slice(0, 7) !== date.slice(0, 7)
              return [
                // Pulsar el hueco crea un evento ese día (con teclado: botón «Nuevo evento»)
                <div key={`${d}-cell`} onClick={() => onCreate(d)} style={{ gridColumn: i + 1, gridRow: '1 / -1' }}
                  className={`cursor-pointer border-r border-white/5 transition-colors hover:bg-white/[0.03] ${i === 6 ? 'border-r-0' : ''} ${outside ? 'bg-obsidian/50' : ''}`} />,
                <button key={d} type="button" onClick={() => onDay(d)} aria-label={`Ver ${dayLabel(d)}`} aria-current={d === today ? 'date' : undefined}
                  style={{ gridColumn: i + 1, gridRow: 1 }}
                  className={`z-[1] m-1 grid h-7 w-7 place-items-center justify-self-center rounded-full font-mono text-xs transition-colors sm:justify-self-start ${
                    d === today ? 'bg-violet text-white' : outside ? 'text-muted/60 hover:bg-white/10' : 'hover:bg-white/10'}`}>
                  {Number(d.slice(8))}
                </button>,
                hidden > 0 && (
                  <button key={`${d}-more`} type="button" onClick={() => onDay(d)} style={{ gridColumn: i + 1, gridRow: LANES + 2 }}
                    aria-label={`${hidden} más el ${dayLabel(d)}`}
                    className="z-[1] mx-0.5 mb-1 truncate rounded-md px-1 text-left text-[11px] text-muted hover:bg-white/10 hover:text-ghost sm:px-1.5">
                    +{hidden}<span className="hidden sm:inline"> más</span>
                  </button>
                ),
              ]
            })}
            {segments.filter((s) => s.lane < LANES).map((s) => <EventChip key={s.event.id} segment={s} row={2} onOpen={onOpen} />)}
          </div>
        )
      })}
    </div>
  )
}
