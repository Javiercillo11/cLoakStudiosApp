import { useEffect, useRef, useState } from 'react'
import { Camera, Eraser, Eye, EyeOff, Github, PenLine, Trash2 } from 'lucide-react'
import type { Profile } from '../lib/types'
import { initials, saveProfile, squareAvatar } from '../lib/profile'
import { Modal } from './Modal'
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
  const [token, setToken] = useState('')
  const [showToken, setShowToken] = useState(false)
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
    setToken(profile?.github_token ?? '')
    setShowToken(false)
    setError(null)
  }, [open, profile])

  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview) }, [avatarPreview])

  const dirty = avatar !== undefined || signed || removeSignature || token.trim() !== (profile?.github_token ?? '')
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
      if (token.trim() !== (profile?.github_token ?? '')) changes.github_token = token
      const p = await saveProfile(profile, changes)
      await onSaved(p)
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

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
              <div className="flex gap-2 sm:flex-col">
                <button type="button" onClick={() => setSigning(true)} className="btn-ghost min-h-9 flex-1 border border-white/10 px-3">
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

        {/* Token GitHub */}
        <section className="border-t border-white/5 pt-5" aria-labelledby="pf-github">
          <label id="pf-github" htmlFor="pf-token" className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <Github size={16} className="text-violet-soft" /> Token de GitHub
          </label>
          <p className="mb-3 text-xs text-muted">Se usa para crear el repositorio privado al aceptar un proyecto nuevo. Necesita el scope «repo» (token clásico) o el permiso «Administration: write» (fine-grained). Solo tú puedes leerlo.</p>
          <div className="relative">
            <input id="pf-token" type={showToken ? 'text' : 'password'} className="input pr-11 font-mono" autoComplete="off"
              spellCheck={false} autoCapitalize="off" maxLength={255} placeholder="github_pat_…" value={token}
              onChange={(e) => setToken(e.target.value)} />
            <button type="button" onClick={() => setShowToken((v) => !v)} className="btn-icon absolute right-0.5 top-1/2 -translate-y-1/2"
              aria-label={showToken ? 'Ocultar token' : 'Mostrar token'} aria-pressed={showToken}>
              {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </section>

        {error && <p className="whitespace-pre-line text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={requestClose} className="btn-ghost flex-1 sm:flex-none">Cancelar</button>
          <button type="button" onClick={save} className="btn-primary flex-1 sm:flex-none" disabled={saving || !dirty}>
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>

      <UnsavedChangesDialog open={askSave} saving={saving}
        onCancel={() => setAskSave(false)}
        onDiscard={() => { setAskSave(false); onClose() }}
        onSave={() => { setAskSave(false); save() }} />
    </Modal>
  )
}
