import { describe, expect, it } from 'vitest'
import { addDays, draftToStored, eventToDraft, eventWhen, layoutDays, layoutTimed, monthWeeks, moveStart, newDraft, step, validateEvent, weekDays } from './calendar'
import type { CalendarEvent } from './types'

const ev = (id: string, start: string, end = start): CalendarEvent => {
  const [start_date, start_time = null] = start.split(' ')
  const [end_date, end_time = null] = end.split(' ')
  return { id, title: id, description: '', location: '', color: 'violet', start_date, start_time, end_date, end_time, created_at: '2026-01-01' }
}

describe('fechas', () => {
  it('suma días también en el cambio de hora y de año', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
  it('la semana empieza en lunes', () => {
    expect(weekDays('2027-01-03')[0]).toBe('2026-12-28')
    expect(weekDays('2026-12-28')[0]).toBe('2026-12-28')
  })
  it('el mes se cubre con semanas completas', () => {
    const dec = monthWeeks('2026-12-15')
    expect([dec[0][0], dec[dec.length - 1][6]]).toEqual(['2026-11-30', '2027-01-03'])
    expect(monthWeeks('2027-02-10')).toHaveLength(4)
  })
  it('avanza por vista sin saltarse meses cortos', () => {
    expect(step('2027-01-31', 'month', 1)).toBe('2027-02-01')
    expect(step('2027-01-31', 'month', -1)).toBe('2026-12-01')
    expect(step('2026-12-28', 'week', 1)).toBe('2027-01-04')
    expect(step('2026-12-28', 'day', -1)).toBe('2026-12-27')
  })
})

describe('layoutDays', () => {
  const days = weekDays('2026-12-28')
  it('recorta los eventos largos y no los pisa', () => {
    const s = layoutDays([ev('corto', '2026-12-29 10:00', '2026-12-29 11:00'), ev('largo', '2026-12-20', '2026-12-30'), ev('sigue', '2027-01-02', '2027-01-09')], days)
    expect(s.map((x) => [x.event.id, x.start, x.span, x.lane, x.before, x.after])).toEqual([
      ['largo', 0, 3, 0, true, false], ['corto', 1, 1, 1, false, false], ['sigue', 5, 2, 0, false, true],
    ])
  })
  it('descarta los de fuera y pinta los nocturnos solo el día en que empiezan', () => {
    const s = layoutDays([ev('fuera', '2026-12-27'), ev('noche', '2026-12-31 22:00', '2027-01-01 02:00')], days)
    expect(s.map((x) => [x.event.id, x.start, x.span])).toEqual([['noche', 3, 1]])
  })
})

describe('layoutTimed', () => {
  it('reparte en columnas solo los que coinciden', () => {
    const b = layoutTimed([
      ev('a', '2026-12-28 09:00', '2026-12-28 11:00'), ev('b', '2026-12-28 10:00', '2026-12-28 12:00'),
      ev('c', '2026-12-28 11:00', '2026-12-28 12:00'), ev('d', '2026-12-28 12:00', '2026-12-28 13:00'),
    ], '2026-12-28')
    expect(b.map((x) => [x.event.id, x.column, x.columns])).toEqual([['a', 0, 2], ['b', 1, 2], ['c', 0, 2], ['d', 0, 1]])
  })
  it('parte los que pasan de medianoche', () => {
    const night = ev('n', '2026-12-28 22:00', '2026-12-29 02:00')
    expect(layoutTimed([night], '2026-12-28')[0]).toMatchObject({ from: 1320, to: 1440 })
    expect(layoutTimed([night], '2026-12-29')[0]).toMatchObject({ from: 0, to: 120 })
    expect(layoutTimed([ev('m', '2026-12-28 22:00', '2026-12-29 00:00')], '2026-12-29')).toEqual([])
  })
  it('no incluye los de todo el día ni los de 24 horas o más', () => {
    expect(layoutTimed([ev('a', '2026-12-28'), ev('b', '2026-12-28 09:00', '2026-12-29 09:00')], '2026-12-28')).toEqual([])
  })
})

describe('formulario', () => {
  it('un evento nuevo dura una hora, aunque cruce la medianoche', () => {
    expect(newDraft('2026-12-31', 1410)).toMatchObject({ start_time: '23:30', end_date: '2027-01-01', end_time: '00:30' })
  })
  it('mover el inicio conserva la duración', () => {
    const d = newDraft('2026-12-28', 600)
    expect(moveStart(d, { start_time: '23:30' })).toMatchObject({ end_date: '2026-12-29', end_time: '00:30' })
    expect(moveStart(d, { start_date: '2027-01-02' })).toMatchObject({ end_date: '2027-01-02', end_time: '11:00' })
    expect(moveStart(d, { start_date: '' })).toMatchObject({ start_date: '', end_date: '2026-12-28' })
  })
  it('valida título y orden', () => {
    const d = { ...newDraft('2026-12-28', 600), title: 'Reunión' }
    expect(validateEvent(d)).toBeNull()
    expect(validateEvent({ ...d, title: ' ' })?.field).toBe('title')
    expect(validateEvent({ ...d, end_time: '09:00' })?.field).toBe('end_time')
    expect(validateEvent({ ...d, end_time: '09:00', all_day: true })).toBeNull()
    expect(validateEvent({ ...d, end_date: '2026-12-27' })?.field).toBe('end_date')
  })
  it('todo el día se guarda sin horas y los segundos de Postgres se quitan', () => {
    expect(draftToStored({ ...newDraft('2026-12-28', 600), all_day: true })).toMatchObject({ start_time: null, end_time: null })
    expect(eventToDraft(ev('a', '2026-12-28 09:00:00', '2026-12-28 10:15:00'))).toMatchObject({ start_time: '09:00', end_time: '10:15', all_day: false })
  })
})

describe('eventWhen', () => {
  it('describe cuándo es', () => {
    expect(eventWhen(ev('a', '2026-12-28'))).toBe('Lunes, 28 de diciembre de 2026 · Todo el día')
    expect(eventWhen(ev('a', '2026-12-28 09:00:00', '2026-12-28 10:00:00'))).toBe('Lunes, 28 de diciembre de 2026 · 09:00 – 10:00')
  })
})
