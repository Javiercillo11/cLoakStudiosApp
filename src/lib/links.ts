/**
 * Enlaces del proyecto (repo y producción). Se admite escribirlos sin "https://":
 * "github.com/x/y" → "https://github.com/x/y". Vacío = sin enlace.
 */
export function normalizeUrl(raw: string): string {
  const v = raw.trim()
  if (!v) return ''
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

/** true si está vacío o es una URL http(s) con dominio */
export function isValidLink(raw: string): boolean {
  const v = normalizeUrl(raw)
  if (!v) return true
  if (v.length > 500) return false
  try {
    const u = new URL(v)
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.')
  } catch {
    return false
  }
}

/** Texto corto para mostrar: sin protocolo ni barra final */
export const displayUrl = (url: string) => url.replace(/^https?:\/\//i, '').replace(/\/$/, '')
