import { supabase } from './supabase'

/** Límites del plan gratuito de Supabase (se pueden ajustar con VITE_DB_QUOTA_MB) */
const envDb = Number((import.meta.env?.VITE_DB_QUOTA_MB as string | undefined) ?? '')
export const DB_QUOTA_BYTES = (envDb > 0 ? envDb : 500) * 1024 * 1024
/** Supabase pausa el proyecto gratuito tras 7 días sin actividad */
export const PAUSE_AFTER_DAYS = 7

/** Filtros de las visitas: se combinan entre sí. referrer '' = visitas directas */
export type ViewFilterKey = 'country' | 'referrer' | 'device' | 'browser' | 'lang' | 'path' | 'dow' | 'hour'
export type ViewFilters = Partial<Record<ViewFilterKey, string>>
export const hasFilters = (f: ViewFilters) => Object.keys(f).length > 0

/** Pulsar un valor lo filtra; volver a pulsarlo quita el filtro */
export function toggleFilter(f: ViewFilters, key: ViewFilterKey, value: string): ViewFilters {
  const { [key]: current, ...rest } = f
  return current === value ? rest : { ...rest, [key]: value }
}

/** Reparto de visitas por una categoría (en el origen, key "" = visita directa) */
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
  /** Visitas con dato en cada reparto (base de los porcentajes) */
  known: Record<'country' | 'referrer' | 'device' | 'browser' | 'lang', number>
  by_hour: { hour: number; views: number }[]
  by_weekday: { dow: number; views: number }[]
  prev_total: number
  leads: number
}

/** Quita del reparto las visitas sin ese dato */
export const withData = (b: Breakdown) => b.filter((x) => x.key !== '')
const sumViews = (b: Breakdown) => b.reduce((s, x) => s + Number(x.views), 0)

export async function fetchViewStats(days = 30, filters: ViewFilters = {}): Promise<ViewStats> {
  // Sin filtros no se envía p_filters: así funciona también antes de ejecutar la migración 016
  const { data, error } = await supabase.rpc('page_views_stats', hasFilters(filters) ? { p_days: days, p_filters: filters } : { p_days: days })
  if (error) throw new Error(error.message)
  const d = (data ?? {}) as Partial<ViewStats>
  const country = d.by_country ? withData(d.by_country) : null
  const referrer = d.by_referrer ?? []
  const device = withData(d.by_device ?? [])
  const browser = withData(d.by_browser ?? [])
  const lang = withData(d.by_lang ?? [])
  return {
    by_day: d.by_day ?? [], top: d.top ?? [], total: Number(d.total ?? 0), last_view: d.last_view ?? null,
    by_country: country, by_referrer: referrer, by_device: device, by_browser: browser, by_lang: lang,
    known: d.known ?? {
      country: sumViews(country ?? []), referrer: sumViews(referrer), device: sumViews(device),
      browser: sumViews(browser), lang: sumViews(lang),
    },
    by_hour: d.by_hour ?? [], by_weekday: d.by_weekday ?? [],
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
  return WEEKDAYS.map((label, i) => ({ label, dow: i + 1, views: map.get(i + 1) ?? 0 }))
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

/** Texto legible de cada categoría. En el origen, la clave vacía es una visita directa. */
export const LABELS = {
  country: (k: string) => (k ? `${flag(k)} ${safe(() => regionNames?.of(k), k)}`.trim() : ''),
  referrer: (k: string) => k || 'Directo',
  device: (k: string) => (k ? (DEVICE[k] ?? k) : ''),
  browser: (k: string) => (k ? (BROWSER[k] ?? k) : ''),
  lang: (k: string) => (k ? cap(safe(() => langNames?.of(k), k)) : ''),
  path: (k: string) => k,
  dow: (k: string) => WEEKDAYS[Number(k) - 1] ?? k,
  hour: (k: string) => `${k} h`,
}

const timeFmt = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })

/** «Actualizado hoy a las 09:30» (o ayer, o el día) */
export function updatedText(at: Date, now = new Date()) {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  const day = isoDay(at) === isoDay(now) ? 'hoy' : isoDay(at) === isoDay(yesterday) ? 'ayer' : `el ${dayFmt.format(at)}`
  return `Actualizado ${day} a las ${timeFmt.format(at)}`
}
