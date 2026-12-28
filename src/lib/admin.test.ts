import { describe, expect, it } from 'vitest'
import { LABELS, fillDays, fillHours, fillWeekdays, flag, riskLevel, sumLast, todayFilters, toggleFilter, trend, updatedText, withData } from './admin'

describe('fillDays', () => {
  it('rellena con 0 los días sin visitas y acaba hoy', () => {
    const s = fillDays([{ day: '2026-11-29', views: 4 }, { day: '2026-11-30', views: 2 }], 3, new Date(2026, 10, 30))
    expect(s).toEqual([{ day: '2026-11-28', views: 0 }, { day: '2026-11-29', views: 4 }, { day: '2026-11-30', views: 2 }])
    expect(sumLast(s, 2)).toBe(6)
  })
  it('cruza el cambio de mes', () => {
    expect(fillDays([], 2, new Date(2026, 11, 1)).map((x) => x.day)).toEqual(['2026-11-30', '2026-12-01'])
  })
})

describe('riskLevel', () => {
  it('sin riesgo con poco uso', () => {
    expect(riskLevel({ dbRatio: 0.1, storageRatio: 0.2 })).toBe('ok')
  })
  it('vigilar a partir del 80 % de la BD o de los ficheros', () => {
    expect(riskLevel({ dbRatio: 0.85, storageRatio: 0 })).toBe('watch')
  })
  it('alto al 95 %; sin datos no hay alarma', () => {
    expect(riskLevel({ dbRatio: 0, storageRatio: 0.96 })).toBe('high')
    expect(riskLevel({ dbRatio: null, storageRatio: null })).toBe('ok')
  })
})

describe('métricas de visitas', () => {
  it('trend compara con el periodo anterior', () => {
    expect(trend(150, 100)).toBe(50)
    expect(trend(50, 100)).toBe(-50)
    expect(trend(10, 0)).toBeNull()
  })
  it('fillHours y fillWeekdays completan los huecos', () => {
    const h = fillHours([{ hour: 9, views: 3 }])
    expect(h).toHaveLength(24)
    expect(h[9].views).toBe(3)
    expect(h[10].views).toBe(0)
    expect(fillWeekdays([{ dow: 7, views: 2 }]).map((x) => x.views)).toEqual([0, 0, 0, 0, 0, 0, 2])
  })
  it('etiquetas: bandera y nombre del país, y textos para la clave vacía', () => {
    expect(flag('ES')).toBe('🇪🇸')
    expect(flag('')).toBe('')
    expect(LABELS.country('ES')).toContain('España')
    expect(LABELS.referrer('')).toBe('Directo')
    expect(LABELS.dow('1')).toBe('Lun')
    expect(LABELS.device('movil')).toBe('Móvil')
    expect(LABELS.service('carta')).toBe('Carta digital con QR')
    expect(LABELS.service('nuevo')).toBe('nuevo')
  })
  it('withData quita las visitas sin dato', () => {
    expect(withData([{ key: '', views: 9 }, { key: 'ES', views: 2 }])).toEqual([{ key: 'ES', views: 2 }])
  })
  it('toggleFilter pone, cambia y quita un filtro (también el origen directo, vacío)', () => {
    expect(toggleFilter({}, 'country', 'ES')).toEqual({ country: 'ES' })
    expect(toggleFilter({ country: 'ES', hour: '9' }, 'country', 'FR')).toEqual({ country: 'FR', hour: '9' })
    expect(toggleFilter({ country: 'ES', hour: '9' }, 'country', 'ES')).toEqual({ hour: '9' })
    expect(toggleFilter({}, 'referrer', '')).toEqual({ referrer: '' })
    expect(toggleFilter({ referrer: '' }, 'referrer', '')).toEqual({})
  })
  it('todayFilters limita al día de la semana actual (domingo = 7) y conserva el resto', () => {
    expect(todayFilters({ country: 'ES' }, new Date(2026, 11, 28))).toEqual({ country: 'ES', dow: '1' })
    expect(todayFilters({}, new Date(2026, 11, 27))).toEqual({ dow: '7' })
  })
  it('updatedText: hoy, ayer u otro día', () => {
    const now = new Date(2027, 0, 1, 12, 0)
    expect(updatedText(new Date(2027, 0, 1, 0, 0), now)).toBe('Actualizado hoy a las 00:00')
    expect(updatedText(new Date(2026, 11, 31, 23, 59), now)).toBe('Actualizado ayer a las 23:59')
    expect(updatedText(new Date(2026, 11, 20, 8, 5), now)).toContain('el 20 dic')
  })
})
