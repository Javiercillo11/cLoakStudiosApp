import { describe, expect, it } from 'vitest'
import { invalidMaterial, materialsSum, parseQuantity } from './materials'

describe('material adicional', () => {
  it('solo admite unidades enteras desde 1', () => {
    expect(parseQuantity(' 25 ')).toBe(25)
    for (const x of ['', '0', '-1', '1,5', 'abc', '100000']) expect(parseQuantity(x)).toBeNull()
  })
  it('suma cantidad × precio, sin errores de decimales', () => {
    const byId = new Map([['a', { price: 0.1 }], ['b', { price: '12.50' }], ['c', {}]])
    expect(materialsSum([{ material_id: 'a', quantity: '3' }, { material_id: 'b', quantity: 2 }], byId)).toBe(25.3)
    expect(materialsSum([{ material_id: 'a', quantity: '' }, { material_id: 'c', quantity: 5 }, { material_id: 'z', quantity: 5 }], byId)).toBe(0)
  })
  it('detecta la cantidad no válida', () => {
    expect(invalidMaterial([])).toBeUndefined()
    expect(invalidMaterial([{ material_id: 'a', quantity: '1' }, { material_id: 'b', quantity: '' }])?.material_id).toBe('b')
  })
})
