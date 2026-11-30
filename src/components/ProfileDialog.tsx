import { useEffect, useRef, useState } from 'react'
import { Camera, ChevronRight, Eraser, Github, PenLine, Trash2 } from 'lucide-react'
import type { Profile } from '../lib/types'
import { initials, saveProfile, squareAvatar } from '../lib/profile'
import { checkGithubToken } from '../lib/github'
import { Modal } from './Modal'
import { GithubTokenDialog, type GithubStatus } from './GithubTokenDialog'
import { SignaturePad, type SignaturePadHandle } from './SignaturePad'
import { UnsavedChangesDialog } from './UnsavedChangesDialog'

interface Props {
  open: boolean
  email: string
  profile: Profile | null
  avatarUrl: string | null
  signatureUrl: string | null
  onClose: () => void
  onSaved: (p: Profile) => Promise<void>
}

export function Avatar({ url, email, size = 40, className = '' }: { url: string | null; email: string; size?: number; className?: string }) {
  return url ? (
    <img src={url} alt="" width={size} height={size} style={{ width: size, height: size }}
      className={`shrink-0 rounded-full object-cover ring-1 ring-white/10 ${className}`} />
  ) : (
    <span style={{ width: size, height: size, fontSize: size * 0.36 }}
      className={`grid shrink-0 place-items-center rounded-full bg-violet/20 font-semibold text-violet-soft ring-1 ring-violet/30 ${className}`} aria-hidden>
      {initials(email)}
    </span>
  )
}

/** Tu perfil: foto, firma (para documentos futuros) y token de GitHub */
export function ProfileDialog({ open, email, profile, avatarUrl, signatureUrl, onClose, onSaved }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const padRef = useRef<SignaturePadHandle>(null)
  /** undefined = sin cambios; null = quitar */
  const [avatar, setAvatar] = useState<Blob | null | undefined>(undefined)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [signing, setSigning] = useState(false)
  const [signed, setSigned] = useState(false)
  const [removeSignature, setRemoveSignature] = useState(false)
  const [github, setGithub] = useState<GithubStatus>({ state: 'none' })
  const [githubOpen, setGithubOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [askSave, setAskSave] = useState(false)

  useEffect(() => {
    if (!open) return
    setAvatar(undefined)
    setAvatarPreview(null)
    setSigning(!profile?.signature_path)
    setSigned(false)
    setRemoveSignature(false)
    setError(null)
    // Solo al abrir o si cambian foto/firma: guardar el token de GitHub no debe borrar lo que se está editando
  }, [open, profile?.avatar_path, profile?.signature_path])

  // Estado de la conexión con GitHub (comprueba el token guardado al abrir el perfil)
  const savedToken = profile?.github_token?.trim() ?? ''
  useEffect(() => {
    if (!open) return
    if (!savedToken) { setGithub({ state: 'none' }); return }
    let alive = true
    setGithub({ state: 'checking' })
    checkGithubToken(savedToken).then((check) => { if (alive) setGithub({ state: 'checked', check }) })
    return () => { alive = false }
  }, [open, savedToken])

  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview) }, [avatarPreview])

  const dirty = avatar !== undefined || signed || removeSignature
  const requestClose = () => (dirty && !saving ? setAskSave(true) : onClose())

  const pickPhoto = async (file?: File) => {
    if (!file) return
    setError(null)
    try {
      const blob = await squareAvatar(file)
      setAvatar(blob)
      setAvatarPreview(URL.createObjectURL(blob))
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const changes: Parameters<typeof saveProfile>[1] = {}
      if (avatar !== undefined) changes.avatar = avatar
      if (signed) changes.signature = await padRef.current?.toBlob() ?? null
      else if (removeSignature) changes.signature = null
      const p = await saveProfile(profile, changes)
      await onSaved(p)
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  /** Conectar ('' = desconectar) se guarda al momento, sin esperar al botón Guardar del perfil */
  const saveToken = async (token: string) => {
    const p = await saveProfile(profile, { github_token: token })
    await onSaved(p)
  }

  const githubDot = github.state === 'checking'
    ? { color: 'bg-white/30 animate-pulse', text: 'Comprobando' }
    : github.state === 'none' ? { color: 'bg-white/25', text: 'Sin conectar' }
    : github.check.ok ? { color: 'bg-success', text: `Conectado como @${github.check.login}` }
    : github.check.reason === 'network' ? { color: 'bg-[#FCD34D]', text: 'No se pudo comprobar' }
    : { color: 'bg-danger', text: 'El token no sirve' }

  const shownAvatar = avatar === null ? null : avatarPreview ?? avatarUrl
  const hasSavedSignature = !!profile?.signature_path && !removeSignature

  return (
    <Modal open={open} title="Tu perfil" onClose={requestClose}>
      <div className="flex flex-col gap-6">
        {/* Foto */}
        <section className="flex items-center gap-4" aria-labelledby="pf-photo">
          <button type="button" onClick={() => fileRef.current?.click()} className="group relative shrink-0 rounded-full"
            aria-label={shownAvatar ? 'Cambiar foto' : 'Añadir foto'}>
            <Avatar url={shownAvatar} email={email} size={80} />
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/55 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <Camera size={20} className="text-white" />
            </span>
          </button>
          <div className="min-w-0">
            <h3 id="pf-photo" className="text-sm font-semibold">Foto de perfil</h3>
            <p className="truncate text-sm text-muted">{email}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="btn-ghost min-h-9 border border-white/10 px-3">
                <Camera size={15} /> {shownAvatar ? 'Cambiar' : 'Añadir foto'}
              </button>
              {shownAvatar && (
                <button type="button" onClick={() => { setAvatar(null); setAvatarPreview(null) }} className="btn-ghost min-h-9 px-3 hover:text-danger">
                  <Trash2 size={15} /> Quitar
                </button>
              )}
            </div>
          </div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; pickPhoto(f) }} />
        </section>

        {/* Firma */}
        <section className="border-t border-white/5 pt-5" aria-labelledby="pf-signature">
          <h3 id="pf-signature" className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <PenLine size={16} className="text-violet-soft" /> Firma
          </h3>
          <p className="mb-3 text-xs text-muted">Para firmar documentos más adelante. Firma con el dedo, el ratón o un lápiz.</p>
          {signing ? (
            <>
              <SignaturePad ref={padRef} label="Recuadro de firma" onChange={(empty) => setSigned(!empty)} />
              <div className="mt-2 flex flex-wrap justify-end gap-2">
                {hasSavedSignature && (
                  <button type="button" onClick={() => { setSigning(false); setSigned(false) }} className="btn-ghost min-h-9 px-3">
                    Mantener la firma guardada
                  </button>
                )}
                <button type="button" onClick={() => padRef.current?.clear()} className="btn-ghost min-h-9 border border-white/10 px-3" disabled={!signed}>
                  <Eraser size={15} /> Borrar
                </button>
              </div>
            </>
          ) : hasSavedSignature ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="grid h-28 flex-1 place-items-center rounded-control border border-white/10 bg-[#F4F4F5] p-3">
                {signatureUrl ? <img src={signatureUrl} alt="Tu firma guardada" className="max-h-full max-w-full object-contain" />
                  : <span className="text-xs text-[#71717A]">Cargando firma…</span>}
              </div>
              <div className="flex flex-wrap gap-2 sm:flex-col sm:flex-nowrap">
                <button type="button" onClick={() => setSigning(true)} className="btn-ghost min-h-9 flex-1 whitespace-nowrap border border-white/10 px-3">
                  <PenLine size={15} /> Firmar de nuevo
                </button>
                <button type="button" onClick={() => setRemoveSignature(true)} className="btn-ghost min-h-9 flex-1 px-3 hover:text-danger">
                  <Trash2 size={15} /> Quitar
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => { setSigning(true); setRemoveSignature(false) }} className="btn-ghost border border-dashed border-white/15">
              <PenLine size={15} /> Añadir firma
            </button>
          )}
          {removeSignature && !signing && <p className="mt-2 text-xs text-[#FCD34D]">La firma se quitará al guardar.</p>}
        </section>

        {/* Conexión con GitHub: el token no se muestra, solo su estado */}
        <section className="border-t border-white/5 pt-5">
          <button type="button" onClick={() => setGithubOpen(true)}
            className="flex items-center gap-3 rounded-control px-3 py-3 text-left transition-colors hover:bg-white/5 focus-visible:bg-white/5 focus-visible:outline-none -mx-3 w-[calc(100%+1.5rem)]"
            aria-label={`GitHub: ${githubDot.text}. Ver o cambiar el token`}>
            <Github size={18} className="shrink-0 text-violet-soft" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">GitHub</span>
              <span className="block truncate text-xs text-muted">{githubDot.text}</span>
            </span>
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${githubDot.color}`} aria-hidden />
            <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden />
          </button>
        </section>

        {error && <p className="whitespace-pre-line text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={requestClose} className="btn-ghost flex-1 sm:flex-none">Cancelar</button>
          <button type="button" onClick={save} className="btn-primary flex-1 sm:flex-none" disabled={saving || !dirty}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>

      <GithubTokenDialog open={githubOpen} status={github} onClose={() => setGithubOpen(false)} onSave={saveToken} />

      <UnsavedChangesDialog open={askSave} saving={saving}
        onCancel={() => setAskSave(false)}
        onDiscard={() => { setAskSave(false); onClose() }}
        onSave={() => { setAskSave(false); save() }} />
    </Modal>
  )
}
