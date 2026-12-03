import { supabase } from './supabase'

/** Límites del plan gratuito de Supabase (se pueden ajustar con VITE_DB_QUOTA_MB) */
const envDb = Number((import.meta.env?.VITE_DB_QUOTA_MB as string | undefined) ?? '')
export const DB_QUOTA_BYTES = (envDb > 0 ? envDb : 500) * 1024 * 1024
/** Supabase pausa el proyecto gratuito tras 7 días sin actividad */
export const PAUSE_AFTER_DAYS = 7

/** Reparto de visitas por una categoría (key "" = visita sin ese dato) */
export type Breakdown = { key: string; views: number }[]

export interface ViewStats {
  by_day: { day: string; views: number }[]
  top: { path: string; views: number }[]
  total: number
  last_view: string | null
  /** Desde la migración 014: null si aún no se ha ejecutado */
  by_country: Breakdown | null
  by_referrer: Breakdown
  by_device: Breakdown
  by_browser: Breakdown
  by_lang: Breakdown
  by_hour: { hour: number; views: number }[]
  by_weekday: { dow: number; views: number }[]
  prev_total: number
  leads: number
}

export async function fetchViewStats(days = 30): Promise<ViewStats> {
  const { data, error } = await supabase.rpc('page_views_stats', { p_days: days })
  if (error) throw new Error(error.message)
  const d = (data ?? {}) as Partial<ViewStats>
  return {
    by_day: d.by_day ?? [], top: d.top ?? [], total: Number(d.total ?? 0), last_view: d.last_view ?? null,
    by_country: d.by_country ?? null, by_referrer: d.by_referrer ?? [], by_device: d.by_device ?? [],
    by_browser: d.by_browser ?? [], by_lang: d.by_lang ?? [], by_hour: d.by_hour ?? [], by_weekday: d.by_weekday ?? [],
    prev_total: Number(d.prev_total ?? 0), leads: Number(d.leads ?? 0),
  }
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

/** Variación porcentual respecto al periodo anterior; null si no hay con qué comparar. */
export const trend = (now: number, prev: number) => (prev > 0 ? Math.round(((now - prev) / prev) * 100) : null)

/** Serie de 24 horas completa (las horas sin visitas valen 0). */
export function fillHours(byHour: { hour: number; views: number }[]) {
  const map = new Map(byHour.map((x) => [Number(x.hour), Number(x.views)]))
  return Array.from({ length: 24 }, (_, hour) => ({ hour, views: map.get(hour) ?? 0 }))
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
/** Serie de lunes a domingo completa (dow ISO: lunes = 1). */
export function fillWeekdays(byWeekday: { dow: number; views: number }[]) {
  const map = new Map(byWeekday.map((x) => [Number(x.dow), Number(x.views)]))
  return WEEKDAYS.map((label, i) => ({ label, views: map.get(i + 1) ?? 0 }))
}

/** Bandera de un código de país ISO de 2 letras (letras indicadoras regionales). */
export const flag = (code: string) =>
  /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : ''

const regionNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['es'], { type: 'region' }) : null
const langNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['es'], { type: 'language' }) : null
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const safe = (fn: () => string | undefined, fallback: string) => { try { return fn() ?? fallback } catch { return fallback } }

const DEVICE: Record<string, string> = { movil: 'Móvil', tablet: 'Tablet', escritorio: 'Escritorio' }
const BROWSER: Record<string, string> = { chrome: 'Chrome', safari: 'Safari', firefox: 'Firefox', edge: 'Edge', opera: 'Opera', samsung: 'Samsung Internet', otro: 'Otro' }

/** Texto legible de cada categoría. La clave vacía tiene su propio texto según el reparto. */
export const LABELS = {
  country: (k: string) => (k ? `${flag(k)} ${safe(() => regionNames?.of(k), k)}`.trim() : 'Sin dato'),
  referrer: (k: string) => k || 'Directo o sin dato',
  device: (k: string) => (k ? (DEVICE[k] ?? k) : 'Sin dato'),
  browser: (k: string) => (k ? (BROWSER[k] ?? k) : 'Sin dato'),
  lang: (k: string) => (k ? cap(safe(() => langNames?.of(k), k)) : 'Sin dato'),
}
