import { supabase } from './supabase'

/** Límites del plan gratuito de Supabase (se pueden ajustar con VITE_DB_QUOTA_MB) */
const envDb = Number((import.meta.env?.VITE_DB_QUOTA_MB as string | undefined) ?? '')
export const DB_QUOTA_BYTES = (envDb > 0 ? envDb : 500) * 1024 * 1024
/** Supabase pausa el proyecto gratuito tras 7 días sin actividad */
export const PAUSE_AFTER_DAYS = 7

export interface ViewStats {
  by_day: { day: string; views: number }[]
  top: { path: string; views: number }[]
  total: number
  last_view: string | null
}

export async function fetchViewStats(days = 30): Promise<ViewStats> {
  const { data, error } = await supabase.rpc('page_views_stats', { p_days: days })
  if (error) throw new Error(error.message)
  const d = (data ?? {}) as Partial<ViewStats>
  return { by_day: d.by_day ?? [], top: d.top ?? [], total: Number(d.total ?? 0), last_view: d.last_view ?? null }
}

export async function fetchDbSize(): Promise<number> {
  const { data, error } = await supabase.rpc('admin_db_size')
  if (error) throw new Error(error.message)
  return Number(data ?? 0)
}

/** YYYY-MM-DD en hora local */
export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Serie diaria completa de `days` días hasta `today` (los días sin visitas valen 0). */
export function fillDays(byDay: { day: string; views: number }[], days: number, today = new Date()) {
  const map = new Map(byDay.map((x) => [x.day.slice(0, 10), Number(x.views)]))
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1 - i))
    const day = isoDay(d)
    return { day, views: map.get(day) ?? 0 }
  })
}

/** Suma de los últimos n días de una serie diaria completa */
export const sumLast = (series: { views: number }[], n: number) => series.slice(-n).reduce((s, x) => s + x.views, 0)

export type Risk = 'ok' | 'watch' | 'high'

/**
 * Riesgo de caída por espacio: el plan gratuito deja de aceptar datos al llenarse la BD o los ficheros.
 * (La pausa por inactividad la evita el keep-alive de la web, que consulta Supabase cada 3 días.)
 */
export function riskLevel({ dbRatio, storageRatio }: { dbRatio: number | null; storageRatio: number | null }): Risk {
  const ratio = Math.max(dbRatio ?? 0, storageRatio ?? 0)
  if (ratio >= 0.95) return 'high'
  if (ratio >= 0.8) return 'watch'
  return 'ok'
}
