import { supabase } from './supabase'
import { parseHundredths } from './milestones'
import type { Announcement, Ink } from './types'

/**
 * Anuncios de la web. Los carteles van en el bucket público "announcements"; la web los pide con
 * active_announcement() y pone encima el contador y el botón, siempre en las mismas zonas (cLoakStudiosWeb,
 * src/components/Announcement.astro). Si cambian aquí medidas o zonas, hay que cambiarlas allí.
 */
export const ANNOUNCEMENT_BUCKET = 'announcements'

export type PosterKind = 'pc' | 'mobile'

type Zone = { x: number; y: number; width: number; height: number }

export interface PosterFormat {
  label: string
  /** Medida a la que se diseña el cartel (px) */
  width: number
  height: number
  /** Ancho con el que se publica: más ligero y suficiente para pantallas de alta densidad */
  output: number
  /** Zona del contador (px del original): debe quedar vacía */
  counter: Zone
  /** Sitio del botón «Pide tu proyecto». La web lo tapa por completo */
  button: Zone
  template: string
}

export const POSTERS: Record<PosterKind, PosterFormat> = {
  pc: { label: 'Imagen PC', width: 3584, height: 2336, output: 2240, counter: { x: 2200, y: 1740, width: 1220, height: 450 }, button: { x: 176, y: 1983, width: 690, height: 194 }, template: 'plantilla-pc.png' },
  mobile: { label: 'Imagen móvil', width: 1664, height: 2432, output: 1248, counter: { x: 80, y: 1630, width: 1504, height: 400 }, button: { x: 96, y: 2144, width: 1472, height: 192 }, template: 'plantilla-movil.png' },
}

// ───────────── Estado ─────────────

export type AnnouncementStatus = 'activo' | 'proximamente' | 'expirado'

export function announcementStatus(a: Pick<Announcement, 'starts_at' | 'ends_at'>, now = Date.now()): AnnouncementStatus {
  if (now >= Date.parse(a.ends_at)) return 'expirado'
  return now >= Date.parse(a.starts_at) ? 'activo' : 'proximamente'
}

// ───────────── Formulario ─────────────

/** Fechas en hora local, como las da <input type="datetime-local"> (YYYY-MM-DDTHH:mm) */
export type AnnouncementDraft = { name: string; code: string; discount: string; starts: string; ends: string }

const pad = (n: number) => String(n).padStart(2, '0')
export function toLocalInput(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export const announcementToDraft = (a: Announcement): AnnouncementDraft => ({
  name: a.name, code: a.code, discount: String(Number(a.discount_pct)).replace('.', ','),
  starts: toLocalInput(new Date(a.starts_at)), ends: toLocalInput(new Date(a.ends_at)),
})

/** Primer error del formulario, o null */
export function validateAnnouncement(d: AnnouncementDraft): string | null {
  if (!d.name.trim()) return 'El nombre es obligatorio.'
  if (!d.code.trim()) return 'Indica el código de descuento.'
  const h = parseHundredths(d.discount)
  if (h === null || h <= 0 || h > 10000) return 'El descuento debe ser un número entre 0 y 100 (máx. 2 decimales).'
  const [from, to] = [Date.parse(d.starts), Date.parse(d.ends)]
  if (Number.isNaN(from)) return 'Indica la fecha de inicio.'
  if (Number.isNaN(to)) return 'Indica la fecha de fin.'
  if (to <= from) return 'La fecha de fin debe ser posterior a la de inicio.'
  return null
}

/** Valores para guardar. Solo llamar tras validar. */
export const announcementToStored = (d: AnnouncementDraft) => ({
  name: d.name.trim(), code: d.code.trim().toUpperCase(), discount_pct: (parseHundredths(d.discount) ?? 0) / 100,
  starts_at: new Date(d.starts).toISOString(), ends_at: new Date(d.ends).toISOString(),
})

// ───────────── Carteles ─────────────

/** Todos los carteles llevan la misma medida exacta: así el contador cae siempre en su sitio */
export function checkPosterSize(kind: PosterKind, width: number, height: number): string | null {
  const f = POSTERS[kind]
  if (width === f.width && height === f.height) return null
  return `${f.label}: debe medir ${f.width} × ${f.height} px y mide ${width} × ${height} px.`
}

/**
 * Analiza la zona del contador (píxeles RGBA): color que se lee mejor encima y si ya hay algo dibujado.
 * Un fondo liso o degradado cambia poco a poco; un texto da saltos bruscos entre píxeles vecinos.
 */
export function inspectCounterZone(data: Uint8ClampedArray, width: number, height: number): { ink: Ink; busy: boolean } {
  let sum = 0
  let jumps = 0
  for (let y = 0; y < height; y++) {
    let prev = -1
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
      sum += l
      if (prev >= 0 && Math.abs(l - prev) > 60) jumps++
      prev = l
    }
  }
  const total = width * height
  return { ink: sum / total > 127 ? 'dark' : 'light', busy: jumps / total > 0.004 }
}

export interface Poster { blob: Blob; ink: Ink; busy: boolean }

/** Comprueba la medida y prepara el cartel para la web (más pequeño y en WebP). */
export async function preparePoster(kind: PosterKind, file: File): Promise<Poster> {
  const f = POSTERS[kind]
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error(`${f.label}: usa PNG, JPG o WEBP.`)
  let img: ImageBitmap
  try {
    img = await createImageBitmap(file)
  } catch {
    throw new Error(`${f.label}: no se pudo leer la imagen.`)
  }
  try {
    const bad = checkPosterSize(kind, img.width, img.height)
    if (bad) throw new Error(bad)
    const canvas = document.createElement('canvas')
    const k = f.output / f.width
    canvas.width = f.output
    canvas.height = Math.round(f.height * k)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('El navegador no puede preparar la imagen.')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const z = f.counter
    const [w, h] = [Math.round(z.width * k), Math.round(z.height * k)]
    const zone = inspectCounterZone(ctx.getImageData(Math.round(z.x * k), Math.round(z.y * k), w, h).data, w, h)
    // Los navegadores que no saben crear WebP devuelven un PNG
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.9))
    if (!blob) throw new Error('El navegador no puede preparar la imagen.')
    return { blob, ...zone }
  } finally {
    img.close()
  }
}

export const posterUrl = (path: string) => supabase.storage.from(ANNOUNCEMENT_BUCKET).getPublicUrl(path).data.publicUrl

async function uploadPoster(kind: PosterKind, blob: Blob) {
  const { data } = await supabase.auth.getSession()
  const uid = data.session?.user.id
  if (!uid) throw new Error('La sesión ha caducado. Vuelve a iniciar sesión.')
  const ext = blob.type === 'image/webp' ? 'webp' : 'png'
  const path = `${uid}/${crypto.randomUUID()}-${kind}.${ext}`
  // Cada versión tiene un nombre nuevo, así que se puede guardar en caché un año
  const up = await supabase.storage.from(ANNOUNCEMENT_BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' })
  if (up.error) throw new Error(up.error.message)
  return path
}

const removePosters = async (paths: string[]) => {
  if (paths.length) await supabase.storage.from(ANNOUNCEMENT_BUCKET).remove(paths)
}

/** Crea o actualiza. Sube antes los carteles nuevos; si la fila no se guarda, los borra. Después borra los sustituidos. */
export async function saveAnnouncement(current: Announcement | null, draft: AnnouncementDraft, posters: Partial<Record<PosterKind, Poster>>) {
  const values: Partial<Announcement> = announcementToStored(draft)
  const uploaded: string[] = []
  const replaced: string[] = []
  try {
    if (posters.pc) {
      values.image_pc = await uploadPoster('pc', posters.pc.blob)
      values.ink_pc = posters.pc.ink
      uploaded.push(values.image_pc)
      if (current) replaced.push(current.image_pc)
    }
    if (posters.mobile) {
      values.image_mobile = await uploadPoster('mobile', posters.mobile.blob)
      values.ink_mobile = posters.mobile.ink
      uploaded.push(values.image_mobile)
      if (current) replaced.push(current.image_mobile)
    }
    const { error } = current
      ? await supabase.from('announcements').update(values).eq('id', current.id)
      : await supabase.from('announcements').insert(values)
    if (error) throw new Error(error.message)
  } catch (err) {
    await removePosters(uploaded)
    throw err
  }
  await removePosters(replaced)
}

export async function deleteAnnouncement(a: Announcement) {
  const { error } = await supabase.from('announcements').delete().eq('id', a.id)
  if (error) throw new Error(error.message)
  await removePosters([a.image_pc, a.image_mobile])
}
