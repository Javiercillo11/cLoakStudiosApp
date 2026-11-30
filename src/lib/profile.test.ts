import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: {} }))
const { initials } = await import('./profile')

describe('initials', () => {
  it('usa las dos primeras partes del email', () => {
    expect(initials('javier.sanchez@clauger.es')).toBe('JS')
  })
  it('sin separadores, las dos primeras letras', () => {
    expect(initials('javiercillo2001@gmail.com')).toBe('JA')
  })
  it('nunca vacío', () => {
    expect(initials('')).toBe('?')
  })
})
