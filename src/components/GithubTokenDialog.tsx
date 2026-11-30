import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, KeyRound, Loader2, RefreshCw, Unlink } from 'lucide-react'
import { Modal } from './Modal'
import { checkGithubToken, type GithubCheck } from '../lib/github'

/** Estado de la conexión con GitHub según el token guardado */
export type GithubStatus = { state: 'none' } | { state: 'checking' } | { state: 'checked'; check: GithubCheck }

interface Props {
  open: boolean
  status: GithubStatus
  onClose: () => void
  /** Guarda el token ('' = desconectar). Lanza si falla. */
  onSave: (token: string) => Promise<void>
}

/**
 * Conexión con GitHub. El token nunca se muestra: solo se puede sustituir o quitar.
 * Antes de guardarlo se comprueba contra GitHub.
 */
export function GithubTokenDialog({ open, status, onClose, onSave }: Props) {
  const [changing, setChanging] = useState(false)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState<'connect' | 'disconnect' | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setChanging(false)
    setToken('')
    setBusy(null)
    setError(null)
  }, [open])

  const connected = status.state === 'checked' && status.check.ok
  const showForm = changing || status.state === 'none'

  const connect = async () => {
    const t = token.trim()
    if (!t) return
    setBusy('connect')
    setError(null)
    const check = await checkGithubToken(t)
    if (!check.ok) {
      setError(check.message)
      setBusy(null)
      return
    }
    try {
      await onSave(t)
      setChanging(false)
      setToken('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const disconnect = async () => {
    setBusy('disconnect')
    setError(null)
    try {
      await onSave('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const close = () => { if (!busy) onClose() }

  return (
    <Modal open={open} size="sm" title="Tu token de GitHub" onClose={close}>
      {showForm ? (
        <form onSubmit={(e) => { e.preventDefault(); connect() }}>
          <label htmlFor="gh-token" className="mb-1 block text-sm font-semibold">{status.state === 'none' ? 'Conecta tu cuenta' : 'Nuevo token'}</label>
          <p className="mb-3 text-xs text-muted">
            Se usa para crear el repositorio privado al aceptar un proyecto nuevo. Necesita el scope «repo» (token clásico)
            o el permiso «Administration: write» (fine-grained). Una vez guardado no se vuelve a mostrar.
          </p>
          <input id="gh-token" type="password" className="input font-mono" autoComplete="off" spellCheck={false}
            autoCapitalize="off" maxLength={255} placeholder="github_pat_…" value={token} autoFocus
            disabled={!!busy} onChange={(e) => setToken(e.target.value)} />
          {error && <p role="alert" className="mt-3 text-sm text-danger [overflow-wrap:anywhere]">{error}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" onClick={() => { if (status.state === 'none') close(); else { setChanging(false); setError(null) } }}
              disabled={!!busy} className="btn-ghost flex-1 sm:flex-none">
              {status.state === 'none' ? 'Cerrar' : 'Volver'}
            </button>
            <button type="submit" disabled={!!busy || !token.trim()} className="btn-primary flex-1 sm:flex-none">
              {busy === 'connect' ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />} Conectar
            </button>
          </div>
        </form>
      ) : (
        <>
          {status.state === 'checking' ? (
            <div className="flex items-center gap-3 rounded-control border border-white/10 bg-white/[0.03] p-4 text-sm text-muted">
              <Loader2 size={20} className="animate-spin" /> Comprobando la conexión…
            </div>
          ) : connected ? (
            <div className="flex items-center gap-3 rounded-control border border-success/25 bg-success/10 p-4">
              <CheckCircle2 size={22} className="shrink-0 text-success" />
              <p className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">
                Conectado como @{(status.check as { login: string }).login}
              </p>
            </div>
          ) : status.state === 'checked' && !status.check.ok ? (
            <div className="flex items-start gap-3 rounded-control border border-[#FCD34D]/25 bg-[#FCD34D]/10 p-4">
              <AlertTriangle size={22} className="shrink-0 text-[#FCD34D]" />
              <div className="min-w-0 text-sm">
                <p className="font-semibold">{status.check.reason === 'network' ? 'No se pudo comprobar' : 'El token guardado no sirve'}</p>
                <p className="mt-0.5 text-xs text-muted [overflow-wrap:anywhere]">{status.check.message}</p>
              </div>
            </div>
          ) : null}
          {error && <p role="alert" className="mt-3 text-sm text-danger [overflow-wrap:anywhere]">{error}</p>}
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
            <button type="button" onClick={disconnect} disabled={!!busy} className="btn-ghost text-danger hover:bg-danger/10 sm:mr-auto">
              {busy === 'disconnect' ? <Loader2 size={16} className="animate-spin" /> : <Unlink size={16} />} Desconectar
            </button>
            <button type="button" onClick={close} disabled={!!busy} className="btn-ghost border border-white/10">Cerrar</button>
            <button type="button" onClick={() => { setChanging(true); setError(null) }} disabled={!!busy} className="btn-primary">
              <RefreshCw size={16} /> Cambiar token
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
