import { useEffect, useMemo, useState } from 'react'
import { Activity, CircleCheck, Database, Eye, HardDrive, ShieldAlert, TriangleAlert } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AdminHeader } from '../components/AdminTabs'
import { StateMessage } from '../components/StateMessage'
import { UsageBar } from '../components/UsageBar'
import { STORAGE_QUOTA_BYTES, STORAGE_WARN_RATIO, storageUsedBytes } from '../lib/attachments'
import { DB_QUOTA_BYTES, PAUSE_AFTER_DAYS, fetchDbSize, fetchViewStats, fillDays, riskLevel, sumLast, type Risk, type ViewStats } from '../lib/admin'

const DAYS = 30
const dayFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' })
const dateTimeFmt = new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const shortDay = (iso: string) => dayFmt.format(new Date(`${iso}T00:00:00`))
const nf = new Intl.NumberFormat('es-ES')

const RISK: Record<Risk, { label: string; text: string; chip: string; icon: typeof CircleCheck; detail: string }> = {
  ok: { label: 'Sin riesgo', text: 'text-success', chip: 'border-success/30 bg-success/10 text-success', icon: CircleCheck,
    detail: 'Base de datos y ficheros muy por debajo del límite del plan gratuito.' },
  watch: { label: 'Vigilar', text: 'text-[#FCD34D]', chip: 'border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FCD34D]', icon: TriangleAlert,
    detail: 'Has superado el 80 % de algún límite. Libera espacio o valora ampliar el plan.' },
  high: { label: 'Riesgo alto', text: 'text-danger', chip: 'border-danger/30 bg-danger/10 text-danger', icon: ShieldAlert,
    detail: 'Casi sin espacio: al llegar al 100 % Supabase deja de aceptar datos y ficheros nuevos.' },
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-control border border-white/5 bg-obsidian p-3 sm:p-4">
      <p className="eyebrow mb-1.5">{label}</p>
      <p className="font-display text-2xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  )
}

const missingMigration = (msg: string) =>
  /page_views|admin_db_size|function|schema cache/i.test(msg) ? 'Falta ejecutar supabase/migrations/011_page_views.sql en Supabase.' : msg

export function Admin() {
  const [storage, setStorage] = useState<number | null>(null)
  const [storageError, setStorageError] = useState<string | null>(null)
  const [db, setDb] = useState<number | null>(null)
  const [dbError, setDbError] = useState<string | null>(null)
  const [views, setViews] = useState<ViewStats | null>(null)
  const [viewsError, setViewsError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    storageUsedBytes().then((n) => alive && setStorage(n)).catch((e: Error) => alive && setStorageError(e.message))
    fetchDbSize().then((n) => alive && setDb(n)).catch((e: Error) => alive && setDbError(missingMigration(e.message)))
    fetchViewStats(DAYS).then((v) => alive && setViews(v)).catch((e: Error) => alive && setViewsError(missingMigration(e.message)))
    return () => { alive = false }
  }, [])

  const series = useMemo(() => (views ? fillDays(views.by_day, DAYS) : []), [views])
  const risk = riskLevel({
    dbRatio: db === null ? null : db / DB_QUOTA_BYTES,
    storageRatio: storage === null ? null : storage / STORAGE_QUOTA_BYTES,
  })
  const R = RISK[risk]
  const loadingAll = storage === null && db === null && !storageError && !dbError

  return (
    <>
      <AdminHeader eyebrow="Sistema" title="Administración" />

      <div className="flex flex-col gap-4 sm:gap-6">
        {/* Estado general */}
        <section className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5" aria-labelledby="health">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-control bg-violet/15 text-violet-soft"><Activity size={17} /></span>
            <div className="min-w-0">
              <h2 id="health" className="flex flex-wrap items-center gap-2 font-semibold">
                Estado del servicio
                {loadingAll ? <span className="text-sm font-normal text-muted">Comprobando…</span> : (
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${R.chip}`}>
                    <R.icon size={13} /> {R.label}
                  </span>
                )}
              </h2>
              <p className="mt-1 text-sm text-muted">{loadingAll ? 'Consultando el uso de Supabase…' : R.detail}</p>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-muted sm:w-72 sm:shrink-0 sm:border-l sm:border-white/5 sm:pl-5">
            La app y la web son estáticas (GitHub Pages): no hay servidor que se caiga por memoria o CPU.
            El punto débil es Supabase gratis, que se pausa tras {PAUSE_AFTER_DAYS} días sin actividad
            (lo evita el keep-alive de la web) y se bloquea al llenarse.
          </p>
        </section>

        <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
          <UsageBar id="usage-files" title="Almacenamiento de ficheros" icon={<HardDrive size={17} />}
            used={storage} quota={STORAGE_QUOTA_BYTES} warnAt={STORAGE_WARN_RATIO}
            error={storageError && 'No se pudo calcular el uso del almacenamiento.'}
            detail="ficheros adjuntos de proyectos y documentación" />
          <UsageBar id="usage-db" title="Base de datos" icon={<Database size={17} />}
            used={db} quota={DB_QUOTA_BYTES} error={dbError} detail="proyectos, notas, solicitudes y visitas" />
        </div>

        {/* Visitas de la web */}
        <section className="card p-4 sm:p-5" aria-labelledby="visits">
          <h2 id="visits" className="mb-4 flex items-center gap-2 text-lg font-semibold">
            <Eye size={18} className="text-violet-soft" /> Visitas a la web
            <span className="font-mono text-xs font-normal text-muted">últimos {DAYS} días</span>
          </h2>
          {viewsError ? (
            <StateMessage title="No se pudieron cargar las visitas" tone="error">{viewsError}</StateMessage>
          ) : !views ? (
            <StateMessage title="Cargando…" />
          ) : (
            <>
              <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Kpi label="Hoy" value={nf.format(sumLast(series, 1))} />
                <Kpi label="7 días" value={nf.format(sumLast(series, 7))} />
                <Kpi label={`${DAYS} días`} value={nf.format(views.total)} />
                <Kpi label="Última visita" value={views.last_view ? dateTimeFmt.format(new Date(views.last_view)) : '—'} />
              </div>

              {views.total === 0 ? (
                <p className="text-sm text-muted">
                  Todavía no hay visitas registradas. Se empiezan a contar en cuanto la web publique el contador
                  (sin cookies ni datos personales: solo la página y el día).
                </p>
              ) : (
                <div className="grid gap-6 lg:grid-cols-3">
                  <div className="h-56 lg:col-span-2" role="img"
                    aria-label={`Visitas por día: ${series.filter((x) => x.views).map((x) => `${shortDay(x.day)} ${x.views}`).join(', ')}`}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={series} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                        <defs>
                          <linearGradient id="viewsFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="#8B5CF6" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
                        <XAxis dataKey="day" tickFormatter={shortDay} tickLine={false} axisLine={false} minTickGap={24}
                          tick={{ fill: '#A1A1AA', fontSize: 12 }} />
                        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#A1A1AA', fontSize: 12 }} />
                        <Tooltip
                          labelFormatter={(d) => shortDay(String(d))}
                          cursor={{ stroke: 'rgba(255,255,255,0.15)' }}
                          contentStyle={{ background: '#18181B', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, color: '#F4F4F5' }}
                          labelStyle={{ color: '#A1A1AA' }}
                          itemStyle={{ color: '#F4F4F5' }}
                        />
                        <Area type="monotone" dataKey="views" name="Visitas" stroke="#8B5CF6" strokeWidth={2}
                          fill="url(#viewsFill)" activeDot={{ r: 4, fill: '#C4B5FD', stroke: '#8B5CF6' }} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div>
                    <h3 className="eyebrow mb-3">Páginas más vistas</h3>
                    <ul className="flex flex-col gap-2.5">
                      {views.top.map((t) => (
                        <li key={t.path} className="text-sm">
                          <div className="mb-1 flex justify-between gap-3">
                            <span className="min-w-0 truncate font-mono text-xs text-ghost" title={t.path}>{t.path}</span>
                            <span className="shrink-0 font-mono text-xs text-muted">{nf.format(t.views)}</span>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-white/5">
                            <div className="h-full rounded-full bg-violet/70" style={{ width: `${(t.views / views.top[0].views) * 100}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  )
}
