import { describe, expect, it } from 'vitest'
import { REPO_NAME_RE, parseGithubRepo, repoDescription, slugRepo } from './github'

describe('parseGithubRepo', () => {
  it('reconoce enlaces de repos de GitHub', () => {
    expect(parseGithubRepo('https://github.com/JaviClauger/restaurante-martin')).toEqual({ owner: 'JaviClauger', repo: 'restaurante-martin' })
    expect(parseGithubRepo('github.com/a/b.git')).toEqual({ owner: 'a', repo: 'b' })
    expect(parseGithubRepo('https://github.com/a/web.v2/tree/main')).toEqual({ owner: 'a', repo: 'web.v2' })
  })

  it('ignora lo que no es un repo', () => {
    expect(parseGithubRepo('')).toBeNull()
    expect(parseGithubRepo('https://gitlab.com/a/b')).toBeNull()
    expect(parseGithubRepo('https://github.com/solo-usuario')).toBeNull()
  })
})

describe('repoDescription', () => {
  it('quita saltos de línea y caracteres de control', () => {
    expect(repoDescription('Web del restaurante\n\nCarta,\treservas\r\n y blog ')).toBe('Web del restaurante Carta, reservas y blog')
  })

  it('limita a 350 caracteres', () => {
    expect(repoDescription('x'.repeat(500)).length).toBe(350)
  })
})

describe('slugRepo', () => {
  it('quita acentos, símbolos y espacios', () => {
    expect(slugRepo('Peluquería Ana & Co')).toBe('peluqueria-ana-co')
    expect(slugRepo('  --Café Ñandú!!  ')).toBe('cafe-nandu')
  })

  it('usa "proyecto" si no queda nada', () => {
    expect(slugRepo('')).toBe('proyecto')
    expect(slugRepo('¡¿?!')).toBe('proyecto')
  })

  it('limita a 100 caracteres sin guion final', () => {
    const s = slugRepo('a'.repeat(99) + ' bbb')
    expect(s.length).toBeLessThanOrEqual(100)
    expect(s.endsWith('-')).toBe(false)
    expect(REPO_NAME_RE.test(s)).toBe(true)
  })
})
