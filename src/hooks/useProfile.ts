import { useCallback, useEffect, useState } from 'react'
import type { Profile } from '../lib/types'
import { getProfile, profileImageUrl } from '../lib/profile'

/** Perfil del usuario con URLs firmadas de la foto y la firma. Si falta la migración 012, queda vacío. */
export function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null)

  const apply = useCallback(async (p: Profile | null) => {
    setProfile(p)
    const [a, s] = await Promise.all([profileImageUrl(p?.avatar_path ?? null), profileImageUrl(p?.signature_path ?? null)])
    setAvatarUrl(a)
    setSignatureUrl(s)
  }, [])

  useEffect(() => {
    getProfile().then(apply).catch(() => { /* sin tabla profiles todavía */ })
  }, [apply])

  return { profile, avatarUrl, signatureUrl, apply }
}
