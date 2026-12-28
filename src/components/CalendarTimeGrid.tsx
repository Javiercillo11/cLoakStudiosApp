import { useLayoutEffect, useRef, type MouseEvent } from 'react'
import type { CalendarEvent } from '../lib/types'
import { NOTE_COLORS } from '../lib/noteColors'
import { dayLabel, eventWhen, isBar, layoutDays, layoutTimed, weekdayLabel } from '../lib/calendar'
import { EventChip } from './CalendarMonth'

/** Alto de una hora, en px */
const HOUR = 52
const HOURS = Array.from({ length: 24 }, (_, h) => h)

/** Vista de día o de semana: franja de «todo el día» y rejilla por horas */
export function CalendarTimeGrid({ days, today, minute, events, onOpen, onCreate, onDay }: {
  days: string[]; today: string
  /** Minuto actual del día, para la línea de «ahora» */
  minute: number
  events: CalendarEvent[]
  onOpen: (e: CalendarEvent) => void
  /** Sin `minute`, evento de todo el día */
  onCreate: (day: string, minute?: number) => void
  onDay: (day: string) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  // Al abrir se ve la jornada, no la madrugada
  useLayoutEffect(() => { if (scroller.current) scroller.current.scrollTop = 7.75 * HOUR }, [])

  const bars = layoutDays(events.filter(isBar), days)
  const lanes = Math.max(1, ...bars.map((b) => b.lane + 1))
  const columns = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }

  const createAt = (e: MouseEvent<HTMLDivElement>, day: string) => {
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top
    onCreate(day, Math.min(47, Math.max(0, Math.floor((y / HOUR) * 2))) * 30)
  }

  return (
    <div ref={scroller} className="card h-[max(28rem,calc(100dvh-17rem))] overflow-auto overscroll-contain">
      <div className={days.length > 1 ? 'min-w-[44rem]' : ''}>
        <div className="sticky top-0 z-20 flex border-b border-white/10 bg-carbon">
          <div className="sticky left-0 z-10 flex w-14 shrink-0 items-end justify-end bg-carbon pb-1.5 pr-2 text-right text-[10px] leading-tight text-muted">Todo el día</div>
          <div className="min-w-0 flex-1">
            <div className="grid" style={columns}>
              {days.map((d) => (
                <button key={d} type="button" onClick={() => onDay(d)} aria-label={`Ver ${dayLabel(d)}`} aria-current={d === today ? 'date' : undefined}
                  className="flex items-center justify-center gap-2 border-l border-white/5 py-2 transition-colors hover:bg-white/5">
                  <span className="eyebrow !tracking-wider">{weekdayLabel(d)}</span>
                  <span className={`grid h-7 w-7 place-items-center rounded-full font-mono text-sm ${d === today ? 'bg-violet text-white' : ''}`}>{Number(d.slice(8))}</span>
                </button>
              ))}
            </div>
            <div className="grid" style={{ ...columns, gridTemplateRows: `repeat(${lanes}, 1.5rem) 0.375rem` }}>
              {days.map((d, i) => (
                <div key={d} onClick={() => onCreate(d)} style={{ gridColumn: i + 1, gridRow: '1 / -1' }}
                  className="cursor-pointer border-l border-white/5 transition-colors hover:bg-white/[0.03]" />
              ))}
              {bars.map((s) => <EventChip key={s.event.id} segment={s} row={1} onOpen={onOpen} />)}
            </div>
          </div>
        </div>

        <div className="flex">
          <div className="sticky left-0 z-10 w-14 shrink-0 bg-carbon" aria-hidden>
            {HOURS.map((h) => (
              <div key={h} style={{ height: HOUR }} className="relative">
                {h > 0 && <span className="absolute -top-2 right-2 font-mono text-[11px] leading-4 text-muted">{String(h).padStart(2, '0')}:00</span>}
              </div>
            ))}
          </div>
          <div className="grid min-w-0 flex-1" style={columns}>
            {days.map((d) => (
              <div key={d} onClick={(e) => createAt(e, d)} className="relative cursor-pointer border-l border-white/5"
                style={{
                  height: 24 * HOUR,
                  backgroundImage: 'linear-gradient(rgb(255 255 255 / 0.06) 1px, transparent 1px)', backgroundSize: `100% ${HOUR}px`,
                }}>
                {layoutTimed(events, d).map(({ event, from, to, column, columns: n }) => {
                  const color = NOTE_COLORS[event.color] ?? NOTE_COLORS.violet
                  const short = to - from < 45
                  return (
                    <button key={event.id} type="button" onClick={(e) => { e.stopPropagation(); onOpen(event) }}
                      title={event.title} aria-label={`${event.title}. ${eventWhen(event)}`}
                      style={{ top: (from / 60) * HOUR + 1, height: ((to - from) / 60) * HOUR - 2, left: `calc(${(column / n) * 100}% + 2px)`, width: `calc(${100 / n}% - 4px)` }}
                      className="absolute overflow-hidden rounded-md bg-carbon text-left text-xs hover:z-[1] hover:brightness-125">
                      <span className={`flex h-full gap-1.5 rounded-md border p-1 ${color.card}`}>
                        <span className={`w-0.5 shrink-0 rounded-full ${color.swatch}`} aria-hidden />
                        <span className={`min-w-0 flex-1 leading-tight ${short ? 'flex items-center gap-1.5' : ''}`}>
                          <span className={`font-medium ${short ? 'max-w-full shrink-0 truncate' : 'line-clamp-2 [overflow-wrap:anywhere]'}`}>{event.title}</span>
                          <span className="block min-w-0 truncate font-mono text-[11px] text-muted">
                            {event.start_time?.slice(0, 5)}{!short && ` – ${event.end_time?.slice(0, 5)}`}
                          </span>
                          {to - from >= 90 && event.location && <span className="block truncate text-[11px] text-muted">{event.location}</span>}
                        </span>
                      </span>
                    </button>
                  )
                })}
                {d === today && (
                  <div className="pointer-events-none absolute inset-x-0 z-[2] h-0.5 bg-danger" style={{ top: (minute / 60) * HOUR - 1 }} aria-hidden>
                    <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-danger" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
