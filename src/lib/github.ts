import { supabase } from './supabase'
import { getProfile } from './profile'
import { normalizeUrl } from './links'
import type { Project } from './types'

/**
 * Creación del repositorio de GitHub al aceptar un proyecto. Se llama a la API de GitHub desde el
 * navegador con el token del perfil (profiles.github_token, solo legible por su dueño).
 * El repo se crea privado, con README, en la cuenta dueña del token.
 */

const API = 'https://api.github.com'

/** Nombres válidos de repositorio en GitHub */
export const REPO_NAME_RE = /^[A-Za-z0-9._-]{1,100}$/

/** "Peluquería Ana & Co" → "peluqueria-ana-co" */
export function slugRepo(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 100)
      .replace(/-+$/, '') || 'proyecto'
  )
}

const headers = (token: string) => ({
  Authorization: `Bearer ${token}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
})

export type GithubCheck =
  | { ok: true; login: string }
  /** invalid: GitHub rechaza el token (caducado, revocado o mal copiado) */
  | { ok: false; reason: 'invalid' | 'scope' | 'network' | 'other'; message: string }

/**
 * Comprueba un token contra GitHub (GET /user). En tokens clásicos exige el scope "repo";
 * los fine-grained no informan de sus permisos, se comprobarán al crear el repo.
 */
export async function checkGithubToken(token: string): Promise<GithubCheck> {
  let res: Response
  try {
    res = await fetch(`${API}/user`, { headers: headers(token) })
  } catch {
    return { ok: false, reason: 'network', message: 'GitHub no responde. Revisa tu conexión.' }
  }
  if (res.status === 401) return { ok: false, reason: 'invalid', message: 'GitHub no acepta este token: puede haber caducado, estar revocado o mal copiado.' }
  if (!res.ok) return { ok: false, reason: 'other', message: `GitHub respondió ${res.status}.` }
  const scopes = res.headers.get('X-OAuth-Scopes')
  if (scopes !== null && !scopes.split(',').map((s) => s.trim()).includes('repo')) {
    return { ok: false, reason: 'scope', message: 'Este token clásico no tiene el scope «repo», necesario para crear repositorios privados.' }
  }
  const { login } = (await res.json()) as { login: string }
  return { ok: true, login }
}

/** Descripción en una sola línea, sin caracteres de control y de 350 caracteres como máximo */
export function repoDescription(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 350).trim()
}

export async function createUserRepo(token: string, name: string, description: string): Promise<string> {
  let res: Response
  try {
    res = await fetch(`${API}/user/repos`, {
      method: 'POST',
      headers: { ...headers(token), 'Content-Type': 'application/json' },
      // GitHub rechaza caracteres de control (saltos de línea, tabuladores…) en la descripción
      body: JSON.stringify({ name, description: repoDescription(description), private: true, auto_init: true }),
    })
  } catch {
    throw new Error('GitHub no responde. Revisa tu conexión e inténtalo de nuevo.')
  }
  if (res.ok) return ((await res.json()) as { html_url: string }).html_url

  if (res.status === 401) throw new Error('El token de GitHub no es válido o ha caducado. Cámbialo en tu perfil.')
  if (res.status === 403 || res.status === 404) {
    throw new Error('El token de GitHub no tiene permiso para crear repositorios. Necesita el scope "repo" (token clásico) o el permiso "Administration: write" (fine-grained).')
  }
  const body = (await res.json().catch(() => null)) as
    { message?: string; errors?: ({ message?: string; code?: string; field?: string } | string)[] } | null
  const details = (body?.errors ?? [])
    .map((e) => (typeof e === 'string' ? e : e.message || [e.field, e.code].filter(Boolean).join(' ')))
    .filter(Boolean)
  if (res.status === 422 && details.some((d) => /already exists/i.test(d))) {
    throw new Error(`Ya existe un repositorio "${name}" en la cuenta del token. Elige otro nombre.`)
  }
  const reason = [body?.message, ...details].filter(Boolean).join(' · ')
  throw new Error(`GitHub respondió ${res.status}${reason ? `: ${reason}` : ''}`)
}

/** "https://github.com/dueño/repo(.git)(/…)" → { owner, repo }; null si no es un repo de GitHub */
export function parseGithubRepo(url: string): { owner: string; repo: string } | null {
  const m = normalizeUrl(url).match(/^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?(?:[/?#].*)?$/i)
  return m ? { owner: m[1], repo: m[2] } : null
}

/** Login de la cuenta de cada token ya comprobado (evita repetir GET /user en cada ficha) */
const loginCache = new Map<string, string>()

/**
 * Comprueba que el repo enlazado en el proyecto sigue existiendo en GitHub:
 * - borrado → vacía repo_url;
 * - renombrado o movido (GitHub redirige) → guarda la URL nueva.
 * Solo actúa sobre repos de la cuenta del token: para otros, un 404 puede ser falta de acceso.
 * Devuelve true si cambió el enlace. Nunca lanza.
 */
export async function syncRepoLink(p: Pick<Project, 'id' | 'repo_url'>): Promise<boolean> {
  try {
    const current = p.repo_url?.trim() ?? ''
    const parsed = parseGithubRepo(current)
    if (!parsed) return false
    const token = (await getProfile())?.github_token?.trim()
    if (!token) return false

    let login = loginCache.get(token)
    if (!login) {
      const check = await checkGithubToken(token)
      if (!check.ok) return false
      login = check.login
      loginCache.set(token, login)
    }
    if (parsed.owner.toLowerCase() !== login.toLowerCase()) return false

    const res = await fetch(`${API}/repos/${parsed.owner}/${parsed.repo}`, { headers: headers(token) })
    let next: string
    if (res.status === 404) next = ''
    else if (res.ok) {
      next = ((await res.json()) as { html_url: string }).html_url
      if (next.toLowerCase() === normalizeUrl(current).replace(/\.git$|\/$/i, '').toLowerCase()) return false
    } else return false

    // Solo si nadie ha cambiado el enlace mientras tanto
    const { data, error } = await supabase.from('projects').update({ repo_url: next })
      .eq('id', p.id).eq('repo_url', current).select('id')
    return !error && !!data?.length
  } catch {
    return false
  }
}

/**
 * Acepta un proyecto nuevo: crea su repo (salvo que ya tenga uno enlazado) y lo pasa a
 * "En desarrollo" con el enlace guardado. Si GitHub falla, el proyecto no cambia.
 */
export async function acceptProject(p: Project, repoName: string): Promise<void> {
  let repoUrl = normalizeUrl(p.repo_url ?? '')
  // Un enlace a un repo borrado no cuenta: se comprueba y se relee antes de reutilizarlo
  if (repoUrl && await syncRepoLink(p)) {
    const { data } = await supabase.from('projects').select('repo_url').eq('id', p.id).single()
    repoUrl = normalizeUrl((data?.repo_url as string | undefined) ?? '')
  }
  if (!repoUrl) {
    if (!REPO_NAME_RE.test(repoName)) throw new Error('El nombre del repositorio solo admite letras, números, ".", "-" y "_".')
    const token = (await getProfile())?.github_token?.trim()
    if (!token) throw new Error('Falta tu token de GitHub. Añádelo en Perfil → Token de GitHub.')
    repoUrl = await createUserRepo(token, repoName, p.description || p.business_name || p.client_name)
  }
  const { error } = await supabase.from('projects')
    .update({ status: 'en_desarrollo', repo_url: repoUrl })
    .eq('id', p.id).eq('status', 'nuevo')
  if (error) throw new Error(`Repositorio creado (${repoUrl}), pero no se pudo actualizar el proyecto: ${error.message}`)
}
