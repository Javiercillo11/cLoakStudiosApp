import { describe, expect, it } from 'vitest'
import { fillDays, riskLevel, sumLast } from './admin'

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
