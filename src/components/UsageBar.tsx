import type { ReactNode } from 'react'
import { formatPct } from '../lib/format'

const toMB = (b: number) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: b < 10 * 1024 * 1024 ? 1 : 0 }).format(b / 1024 / 1024)

/** Tarjeta de uso frente a un límite (almacenamiento, base de datos) con barra de progreso */
export function UsageBar({ id, title, icon, used, quota, error, detail, warnAt = 0.8 }: {
  id: string
  title: string
  icon: ReactNode
  used: number | null
  quota: number
  error?: string | null
  detail: string
  warnAt?: number
}) {
  const ratio = used === null ? 0 : used / quota
  const pct = Math.min(100, ratio * 100)
  const tone = ratio >= 0.95 ? 'bg-danger' : ratio >= warnAt ? 'bg-[#F59E0B]' : 'bg-violet'
  const pctText = error ? '—' : used === null ? '…' : formatPct(pct < 10 ? Math.round(pct * 10) / 10 : Math.round(pct))
  return (
    <section className="card p-4 sm:p-5" aria-labelledby={id}>
      <div className="mb-3 flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-violet/15 text-violet-soft">{icon}</span>
        <h2 id={id} className="min-w-0 flex-1 truncate font-semibold">{title}</h2>
        <span className="shrink-0 font-mono text-sm text-ghost">
          {error || used === null ? pctText : <>{toMB(used)} MB <span className="text-muted">/ {toMB(quota)} MB</span></>}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label={`Uso de ${title.toLowerCase()}`}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
        <div className={`h-full rounded-full transition-[width] duration-700 ease-out ${tone}`} style={{ width: `${used ? Math.max(pct, 0.5) : 0}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted">
        {error ? error : <><span className="font-mono text-ghost">{pctText}</span> usado · {detail}</>}
      </p>
    </section>
  )
}
