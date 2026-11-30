import { supabase } from './supabase'
import { BUCKET } from './attachments'
import type { Profile } from './types'

/**
 * Perfil del usuario (tabla profiles, migración 012). Foto y firma se guardan en el bucket
 * privado de adjuntos, en {uid}/profile/. Cada versión lleva un nombre nuevo (evita la caché)
 * y la anterior se borra al guardar.
 */

async function uid() {
  const { data } = await supabase.auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('La sesión ha caducado. Vuelve a iniciar sesión.')
  return id
}

export async function getProfile(): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').maybeSingle()
  if (error) throw new Error(error.message)
  return (data as Profile | null) ?? null
}

/** URL firmada (1 h) para ver la foto o la firma */
export async function profileImageUrl(path: string | null) {
  if (!path) return null
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600)
  if (error) return null
  return data.signedUrl
}

async function uploadImage(kind: 'avatar' | 'signature', blob: Blob) {
  const type = blob.type === 'image/jpeg' ? 'image/jpeg' : 'image/png'
  const path = `${await uid()}/profile/${kind}-${Date.now()}.${type === 'image/jpeg' ? 'jpg' : 'png'}`
  const up = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: type, upsert: false })
  if (up.error) throw new Error(up.error.message)
  return path
}

/**
 * Guarda los cambios del perfil. Sube primero las imágenes nuevas; si la fila no se puede guardar,
 * las borra. Tras guardar, borra las imágenes sustituidas.
 */
export async function saveProfile(current: Profile | null, changes: {
  avatar?: Blob | null
  signature?: Blob | null
  github_token?: string
}) {
  const uploaded: string[] = []
  try {
    const values: Partial<Profile> = {}
    if (changes.avatar !== undefined) {
      values.avatar_path = changes.avatar ? await uploadImage('avatar', changes.avatar) : null
      if (values.avatar_path) uploaded.push(values.avatar_path)
    }
    if (changes.signature !== undefined) {
      values.signature_path = changes.signature ? await uploadImage('signature', changes.signature) : null
      if (values.signature_path) uploaded.push(values.signature_path)
    }
    if (changes.github_token !== undefined) values.github_token = changes.github_token.trim()

    const { data, error } = await supabase.from('profiles').upsert({ user_id: await uid(), ...values }).select('*').single()
    if (error) throw new Error(error.message)

    const replaced = [
      values.avatar_path !== undefined ? current?.avatar_path : null,
      values.signature_path !== undefined ? current?.signature_path : null,
    ].filter((p): p is string => !!p)
    if (replaced.length) await supabase.storage.from(BUCKET).remove(replaced)
    return data as Profile
  } catch (err) {
    if (uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded)
    const msg = (err as Error).message
    throw new Error(/profiles|schema cache|row-level security/i.test(msg)
      ? `${msg}. Falta ejecutar supabase/migrations/012_profiles.sql en Supabase.`
      : msg)
  }
}

/** Recorta la imagen al cuadrado central y la reduce a `size` px (JPEG). */
export async function squareAvatar(file: File, size = 256): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Elige una imagen JPG, PNG o WEBP.')
  if (file.size > 15 * 1024 * 1024) throw new Error('La imagen es demasiado grande (máx. 15 MB).')
  const bitmap = await createImageBitmap(file)
  try {
    const side = Math.min(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.fillStyle = '#18181B' // fondo para PNG con transparencia
    ctx.fillRect(0, 0, size, size)
    ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo procesar la imagen.'))), 'image/jpeg', 0.88))
  } finally {
    bitmap.close()
  }
}

/** Iniciales para el avatar sin foto: "javier.sanchez@x" → "JS" */
export function initials(email: string) {
  const local = email.split('@')[0] ?? ''
  const parts = local.split(/[._\-+\s]+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : local.replace(/[^a-z]/gi, '').slice(0, 2)
  return (letters || '?').toUpperCase()
}
