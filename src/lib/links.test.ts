import { describe, expect, it } from 'vitest'
import { displayUrl, isValidLink, normalizeUrl } from './links'

describe('enlaces del proyecto', () => {
  it('añade https:// si falta', () => {
    expect(normalizeUrl(' github.com/cloak/app ')).toBe('https://github.com/cloak/app')
    expect(normalizeUrl('http://x.es')).toBe('http://x.es')
    expect(normalizeUrl('  ')).toBe('')
  })
  it('valida', () => {
    expect(isValidLink('')).toBe(true)
    expect(isValidLink('cloakstudios.app')).toBe(true)
    expect(isValidLink('hola')).toBe(false)
    expect(isValidLink('javascript:alert(1)')).toBe(false)
  })
  it('texto corto', () => {
    expect(displayUrl('https://github.com/cloak/app/')).toBe('github.com/cloak/app')
  })
})
