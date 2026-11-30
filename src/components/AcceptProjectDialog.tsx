import { useEffect, useState } from 'react'
import { Check, Github, Loader2, Trash2 } from 'lucide-react'
import { Modal } from './Modal'
import { REPO_NAME_RE, slugRepo } from '../lib/github'
import type { Project } from '../lib/types'

interface Props {
  project: Project | null
  onClose: () => void
  /** Crea el repo y pasa el proyecto a "En desarrollo". Lanza si falla. */
  onAccept: (p: Project, repoName: string) => Promise<void>
  /** Elimina el proyecto. Lanza si falla. */
  onReject: (p: Project) => Promise<void>
}

/** Popup para decidir un proyecto en estado "Nuevo": aceptarlo (crea el repo) o rechazarlo (se elimina). */
export function AcceptProjectDialog({ project: p, onClose, onAccept, onReject }: Props) {
  const [repoName, setRepoName] = useState('')
  const [confirmReject, setConfirmReject] = useState(false)
  const [busy, setBusy] = useState<'accept' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!p) return
    setRepoName(slugRepo(p.business_name?.trim() || p.client_name))
    setConfirmReject(false)
    setBusy(null)
    setError(null)
  }, [p?.id])

  const name = p ? p.business_name?.trim() || p.client_name : ''
  const hasRepo = !!p?.repo_url?.trim()
  const validName = hasRepo || REPO_NAME_RE.test(repoName)

  const run = async (kind: 'accept' | 'reject') => {
    if (!p) return
    setBusy(kind)
    setError(null)
    try {
      if (kind === 'accept') await onAccept(p, repoName.trim())
      else await onReject(p)
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setBusy(null)
    }
  }

  return (
    <Modal open={!!p} size="sm" title={name} onClose={() => { if (!busy) onClose() }}>
      {confirmReject ? (
        <>
          <p className="mb-6 text-sm text-muted [overflow-wrap:anywhere]">
            Se eliminará «{name}» con sus notas y adjuntos. Esta acción no se puede deshacer.
          </p>
          {error && <p role="alert" className="mb-4 text-sm text-danger [overflow-wrap:anywhere]">{error}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => { setConfirmReject(false); setError(null) }} disabled={!!busy} className="btn-ghost">Volver</button>
            <button type="button" onClick={() => run('reject')} disabled={!!busy} className="btn-danger whitespace-nowrap">
              {busy === 'reject' ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Eliminar proyecto
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">
            <strong className="text-ghost">Proyecto nuevo.</strong> Si lo aceptas, pasa a <strong className="text-ghost">En desarrollo</strong>
            {hasRepo ? ' con el repositorio que ya tiene enlazado.' : ' y se crea su repositorio privado en tu cuenta de GitHub.'}
            {' '}Si lo rechazas, se elimina.
          </p>
          {!hasRepo && (
            <div className="mb-4">
              <label htmlFor="accept-repo" className="mb-1 flex items-center gap-2 text-sm font-semibold">
                <Github size={15} className="text-violet-soft" /> Nombre del repositorio
              </label>
              <input id="accept-repo" className="input font-mono" autoComplete="off" spellCheck={false} autoCapitalize="off"
                maxLength={100} value={repoName} disabled={!!busy} onChange={(e) => setRepoName(e.target.value)}
                aria-invalid={!validName} />
              {!validName && <p className="mt-1 text-xs text-danger">Solo letras, números, «.», «-» y «_» (máx. 100).</p>}
            </div>
          )}
          {error && <p role="alert" className="mb-4 text-sm text-danger [overflow-wrap:anywhere]">{error}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => { setConfirmReject(true); setError(null) }} disabled={!!busy} className="btn-danger sm:mr-auto">
              <Trash2 size={16} /> Rechazar
            </button>
            <button type="button" onClick={() => run('accept')} disabled={!!busy || !validName} className="btn-primary whitespace-nowrap">
              {busy === 'accept' ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              {hasRepo ? 'Aceptar' : 'Aceptar y crear repo'}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
