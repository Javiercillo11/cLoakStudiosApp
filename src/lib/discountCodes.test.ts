import { describe, expect, it } from 'vitest'
import { codeToStored, validateCode } from './discountCodes'

describe('códigos de descuento', () => {
  it('se guardan en mayúsculas y sin espacios alrededor', () => {
    expect(codeToStored({ code: ' insta10 ', discount: '12,5', enabled: false })).toEqual({ code: 'INSTA10', discount_pct: 12.5, enabled: false })
  })

  it('exige código, porcentaje válido y que no esté repetido', () => {
    const d = { code: 'insta10', discount: '10', enabled: true }
    expect(validateCode(d)).toBeNull()
    expect(validateCode({ ...d, code: ' ' })).toMatch(/Indica/)
    expect(validateCode({ ...d, discount: '0' })).toMatch(/entre 0 y 100/)
    expect(validateCode({ ...d, discount: '101' })).toMatch(/entre 0 y 100/)
    expect(validateCode(d, [{ code: 'INSTA10' }])).toMatch(/Ya existe/)
  })
})
