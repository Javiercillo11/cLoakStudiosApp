import type { ProjectMaterial } from './types'

/** Material elegido mientras se edita el proyecto: la cantidad es el texto que se escribe */
export type MaterialDraft = { material_id: string; quantity: string }

export const MAX_QUANTITY = 99999

/** Unidades enteras de 1 a 99999; null si no es válido */
export function parseQuantity(input: string): number | null {
  const s = input.trim()
  if (!/^\d{1,5}$/.test(s)) return null
  const n = Number(s)
  return n >= 1 && n <= MAX_QUANTITY ? n : null
}

export const materialsToDraft = (rows?: ProjectMaterial[]): MaterialDraft[] =>
  (rows ?? []).map((m) => ({ material_id: m.material_id, quantity: String(m.quantity) }))

/** Primer material con cantidad no válida, o undefined */
export const invalidMaterial = (rows: MaterialDraft[]) => rows.find((m) => parseQuantity(m.quantity) === null)

/** Suma (€) del material de un proyecto: cantidad × precio por unidad. Lo desconocido o no válido cuenta 0. */
export function materialsSum(
  rows: { material_id: string; quantity: string | number }[],
  materialById: Map<string, { price?: number | string }>,
) {
  return rows.reduce((cents, m) => {
    const price = Math.round(Number(materialById.get(m.material_id)?.price ?? 0) * 100)
    return cents + price * (parseQuantity(String(m.quantity)) ?? 0)
  }, 0) / 100
}
