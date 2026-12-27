import { parseHundredths } from './milestones'
import type { DiscountCode } from './types'

/** Códigos de descuento sin fecha (redes sociales…). Los de los anuncios van en cada anuncio. */
export type DiscountCodeDraft = { code: string; discount: string; enabled: boolean }

export const EMPTY_CODE: DiscountCodeDraft = { code: '', discount: '', enabled: true }

export const codeToDraft = (c: DiscountCode): DiscountCodeDraft => ({
  code: c.code, discount: String(Number(c.discount_pct)).replace('.', ','), enabled: c.enabled,
})

/** Primer error del formulario, o null. `others`: los demás códigos ya creados */
export function validateCode(d: DiscountCodeDraft, others: Pick<DiscountCode, 'code'>[] = []): string | null {
  const code = d.code.trim().toUpperCase()
  if (!code) return 'Indica el código de descuento.'
  if (others.some((o) => o.code === code)) return `Ya existe el código ${code}.`
  const h = parseHundredths(d.discount)
  if (h === null || h <= 0 || h > 10000) return 'El descuento debe ser un número entre 0 y 100 (máx. 2 decimales).'
  return null
}

/** Valores para guardar. Solo llamar tras validar. */
export const codeToStored = (d: DiscountCodeDraft) => ({
  code: d.code.trim().toUpperCase(), discount_pct: (parseHundredths(d.discount) ?? 0) / 100, enabled: d.enabled,
})
