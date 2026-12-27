import type { ExtraCharge } from './types'
import { newMilestoneId, parseHundredths, parsePrice } from './milestones'

/**
 * Precio del proyecto (todo en céntimos enteros):
 *   subtotal = suma de servicios + material adicional + cargos adicionales (dietas, kilometraje…)
 *   descuento = subtotal × % descuento
 *   total = subtotal − descuento
 */

/** Cargo mientras se edita: el importe es el texto que escribe el usuario */
export type ExtraDraft = { id: string; description: string; amount: string }

export const emptyExtra = (description = ''): ExtraDraft => ({ id: newMilestoneId(), description, amount: '' })

export const extraToDraft = (e: ExtraCharge): ExtraDraft => ({
  id: e.id, description: e.description, amount: String(e.amount).replace('.', ','),
})

const toCents = (eur: number) => Math.round((Number(eur) || 0) * 100)

export interface PriceBreakdown {
  services: number
  materials: number
  extras: number
  subtotal: number
  discountPct: number
  discount: number
  total: number
}

/** Desglose a partir de la suma de servicios (€), los cargos, el % de descuento (texto o número) y la suma del material (€). */
export function priceBreakdown(servicesSum: number, extras: { amount: string | number }[], discount: string | number, materialsSum = 0): PriceBreakdown {
  const servicesC = toCents(servicesSum)
  const materialsC = toCents(materialsSum)
  const extrasC = extras.reduce((sum, e) => {
    const v = typeof e.amount === 'number' ? e.amount : parsePrice(e.amount)
    return sum + (v !== null && v > 0 ? toCents(v) : 0)
  }, 0)
  const subtotalC = servicesC + materialsC + extrasC
  const h = typeof discount === 'number' ? Math.round(discount * 100) : (discount.trim() ? parseHundredths(discount) : 0)
  const dH = h !== null && h >= 0 && h <= 10000 ? h : 0
  const discountC = Math.round((subtotalC * dH) / 10000)
  return {
    services: servicesC / 100,
    materials: materialsC / 100,
    extras: extrasC / 100,
    subtotal: subtotalC / 100,
    discountPct: dH / 100,
    discount: discountC / 100,
    total: (subtotalC - discountC) / 100,
  }
}

export interface PricingErrors {
  extras: Record<string, { description?: string; amount?: string }>
  discount?: string
}

export function validatePricing(extras: ExtraDraft[], discount: string): PricingErrors & { valid: boolean } {
  const out: PricingErrors = { extras: {} }
  for (const e of extras) {
    const err: { description?: string; amount?: string } = {}
    if (!e.description.trim()) err.description = 'Indica el concepto.'
    const v = parsePrice(e.amount)
    if (!e.amount.trim()) err.amount = 'Indica el importe.'
    else if (v === null) err.amount = 'Importe no válido.'
    else if (v <= 0) err.amount = 'Debe ser mayor que 0.'
    if (err.description || err.amount) out.extras[e.id] = err
  }
  if (discount.trim()) {
    const h = parseHundredths(discount)
    if (h === null) out.discount = 'Número no válido (máx. 2 decimales).'
    else if (h < 0) out.discount = 'No puede ser negativo.'
    else if (h > 10000) out.discount = 'No puede superar el 100 %.'
  }
  return { ...out, valid: !out.discount && Object.keys(out.extras).length === 0 }
}

/** Cargos tal y como se guardan. Solo llamar tras validar. */
export const extrasToStored = (extras: ExtraDraft[]): ExtraCharge[] =>
  extras.map((e) => ({ id: e.id, description: e.description.trim(), amount: parsePrice(e.amount) ?? 0 }))

export const discountToStored = (discount: string) => (discount.trim() ? (parseHundredths(discount) ?? 0) / 100 : 0)

/** Código de descuento de un proyecto y el % que le corresponde */
export type AppliedCode = { code: string; pct: number }

/** El código que sigue aplicado, o '': al cambiar el % a mano, el descuento ya no es el del código. */
export const activeCode = (applied: AppliedCode | null, discount: string) =>
  applied && applied.pct > 0 && discountToStored(discount) === applied.pct ? applied.code : ''

/** Precio de un paquete: suma de sus servicios menos el % de descuento (0–100). */
export function packagePrice(prices: number[], discount: string | number) {
  const sum = prices.reduce((a, b) => a + (Number(b) || 0), 0)
  const b = priceBreakdown(sum, [], discount)
  return { services: b.services, discountPct: b.discountPct, discount: b.discount, total: b.total }
}

/**
 * Suma (€) de lo contratado en un proyecto: servicios sueltos + paquetes (cada paquete
 * con su propio descuento ya aplicado). Ids desconocidos cuentan 0.
 */
export function itemsSum(
  serviceIds: string[],
  packageIds: string[],
  serviceById: Map<string, { price: number | string }>,
  packageById: Map<string, { discount_pct: number | string; package_services: { service_id: string }[] }>,
) {
  const priceOf = (id: string) => Number(serviceById.get(id)?.price ?? 0)
  const cents = (eur: number) => Math.round(eur * 100)
  let total = serviceIds.reduce((sum, id) => sum + cents(priceOf(id)), 0)
  for (const id of packageIds) {
    const pk = packageById.get(id)
    if (pk) total += cents(packagePrice(pk.package_services.map((x) => priceOf(x.service_id)), Number(pk.discount_pct)).total)
  }
  return total / 100
}
