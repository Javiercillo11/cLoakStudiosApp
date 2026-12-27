import { describe, expect, it } from 'vitest'
import {
  POSTERS, announcementStatus, announcementToStored, checkPosterSize, inspectCounterZone, toLocalInput, validateAnnouncement,
} from './announcements'

const draft = { name: 'Navidad', code: ' navidad10 ', discount: '10', starts: '2026-12-20T00:00', ends: '2027-01-06T23:59' }

describe('anuncios', () => {
  it('estado según las fechas, con los límites exactos', () => {
    const a = { starts_at: '2026-12-20T00:00:00Z', ends_at: '2026-12-31T00:00:00Z' }
    expect(announcementStatus(a, Date.parse('2026-12-19T23:59:59Z'))).toBe('proximamente')
    expect(announcementStatus(a, Date.parse('2026-12-20T00:00:00Z'))).toBe('activo')
    expect(announcementStatus(a, Date.parse('2026-12-31T00:00:00Z'))).toBe('expirado')
  })
  it('valida el formulario', () => {
    expect(validateAnnouncement(draft)).toBeNull()
    expect(validateAnnouncement({ ...draft, name: ' ' })).toMatch('nombre')
    expect(validateAnnouncement({ ...draft, code: '' })).toMatch('código')
    for (const discount of ['', '0', '101', 'x']) expect(validateAnnouncement({ ...draft, discount })).toMatch('descuento')
    expect(validateAnnouncement({ ...draft, ends: '' })).toMatch('fin')
    expect(validateAnnouncement({ ...draft, ends: draft.starts })).toMatch('posterior')
  })
  it('guarda las fechas en UTC sin perder la hora local', () => {
    const v = announcementToStored(draft)
    expect(v).toMatchObject({ code: 'NAVIDAD10', discount_pct: 10 })
    expect(toLocalInput(new Date(v.starts_at))).toBe(draft.starts)
  })
  it('exige la medida exacta', () => {
    expect(checkPosterSize('pc', 3584, 2336)).toBeNull()
    expect(checkPosterSize('pc', 1664, 2432)).toContain('3584 × 2336')
    for (const f of Object.values(POSTERS)) expect((f.height * f.output) / f.width).toBe(Math.round((f.height * f.output) / f.width))
  })
  it('elige el color del contador y detecta si ya hay algo dibujado', () => {
    const zone = (lum: (x: number) => number) => {
      const d = new Uint8ClampedArray(100 * 10 * 4)
      for (let i = 0; i < 1000; i++) d.fill(lum(i % 100), i * 4, i * 4 + 3)
      return inspectCounterZone(d, 100, 10)
    }
    expect(zone((x) => 230 + x / 10)).toEqual({ ink: 'dark', busy: false })
    expect(zone(() => 10)).toEqual({ ink: 'light', busy: false })
    expect(zone((x) => (x % 20 < 4 ? 0 : 240)).busy).toBe(true)
  })
})
