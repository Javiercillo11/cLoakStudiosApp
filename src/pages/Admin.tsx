import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, CircleCheck, Database, Eye, HardDrive, RefreshCw, ShieldAlert, TriangleAlert, X } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AdminHeader } from '../components/AdminTabs'
import { Kpi } from '../components/Kpi'
import { StateMessage } from '../components/StateMessage'
import { UsageBar } from '../components/UsageBar'
import { STORAGE_QUOTA_BYTES, STORAGE_WARN_RATIO, storageUsedBytes } from '../lib/attachments'
import { DB_QUOTA_BYTES, LABELS, PAUSE_AFTER_DAYS, TODAY, fetchDbSize, fetchViewStats, fillDays, fillHours, fillWeekdays, hasFilters, riskLevel, sumLast, toggleFilter, trend, updatedText, type Breakdown, type Risk, type ViewFilterKey, type ViewFilters, type ViewStats } from '../lib/admin'

const PERIODS = [TODAY, 7, 30, 90]
const FILTER_NAME: Record<ViewFilterKey, string> = {
  country: 'País', referrer: 'Origen', device: 'Dispositivo', browser: 'Navegador', lang: 'Idioma', path: 'Página', dow: 'Día', hour: 'Hora',
}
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

const TOOLTIP = {
  cursor: { fill: 'rgba(255,255,255,0.05)' },
  contentStyle: { background: '#18181B', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, color: '#F4F4F5' },
  labelStyle: { color: '#A1A1AA' },
  itemStyle: { color: '#F4F4F5' },
}

/** Lista con barras proporcionales: páginas, países, origen, dispositivo… Con onPick, pulsar una fila filtra por ella. */
function Bars({ title, rows, total, mono, selected, onPick }: {
  title: string; rows: { key: string; label: string; views: number }[]; total?: number; mono?: boolean
  selected?: string; onPick?: (key: string) => void
}) {
  const max = Math.max(1, ...rows.map((r) => r.views))
  return (
    <div className="min-w-0">
      <h3 className="eyebrow mb-3">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-muted">Sin datos.</p> : (
        <ul className="-mx-2 flex flex-col">
          {rows.map((r) => {
            const content = (
              <>
                <span className="mb-1 flex justify-between gap-3">
                  <span className={`min-w-0 truncate text-xs text-ghost ${mono ? 'font-mono' : ''}`}>{r.label}</span>
                  <span className="shrink-0 font-mono text-xs text-muted">
                    {nf.format(r.views)}{total ? ` · ${Math.round((r.views / total) * 100)} %` : ''}
                  </span>
                </span>
                <span className="block h-1 overflow-hidden rounded-full bg-white/5">
                  <span className="block h-full rounded-full bg-violet/70" style={{ width: `${(r.views / max) * 100}%` }} />
                </span>
              </>
            )
            return (
              <li key={r.key}>
                {onPick ? (
                  <button type="button" onClick={() => onPick(r.key)} aria-pressed={selected === r.key}
                    title={selected === r.key ? 'Quitar filtro' : `Filtrar por ${r.label}`}
                    className={`block w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-white/5 ${selected === r.key ? 'bg-violet/10' : ''}`}>
                    {content}
                  </button>
                ) : <div className="px-2 py-1.5">{content}</div>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

const rowsOf = (b: Breakdown, label: (k: string) => string) => b.map((x) => ({ key: x.key, label: label(x.key), views: Number(x.views) }))

/** Barras pequeñas para el reparto por hora y por día de la semana. Pulsar una columna filtra por ella. */
function MiniBars({ title, data, xKey, idKey, tick, selected, onPick, height = 'h-36' }: {
  title: string; data: Record<string, number | string>[]; xKey: string; idKey: string; tick?: (v: number | string) => string
  selected?: string; onPick: (key: string) => void; height?: string
}) {
  return (
    <div className="min-w-0">
      <h3 className="eyebrow mb-3">{title}</h3>
      <div className={height} role="img" aria-label={`${title}: ${data.filter((d) => Number(d.views) > 0).map((d) => `${tick ? tick(d[xKey]) : d[xKey]} ${d.views}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, left: -28, bottom: 0 }} className="cursor-pointer"
            onClick={(s) => {
              const row = data[s?.activeTooltipIndex ?? -1]
              if (row && (Number(row.views) > 0 || String(row[idKey]) === selected)) onPick(String(row[idKey]))
            }}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
            <XAxis dataKey={xKey} tickFormatter={tick} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={10} tick={{ fill: '#A1A1AA', fontSize: 11 }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#A1A1AA', fontSize: 11 }} />
            <Tooltip {...TOOLTIP} labelFormatter={(v) => (tick ? tick(v as number | string) : String(v))} />
            <Bar dataKey="views" name="Visitas" fill="#8B5CF6" radius={[3, 3, 0, 0]}>
              {data.map((d) => <Cell key={String(d[idKey])} fill={String(d[idKey]) === selected ? '#C4B5FD' : '#8B5CF6'} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

const missingMigration = (msg: string) =>
  /page_views|admin_db_size|function|schema cache/i.test(msg) ? 'Falta ejecutar en Supabase alguna migración de visitas: 011_page_views.sql, 014_page_view_metrics.sql o 016_page_view_filters.sql.' : msg

export function Admin() {
  const [storage, setStorage] = useState<number | null>(null)
  const [storageError, setStorageError] = useState<string | null>(null)
  const [db, setDb] = useState<number | null>(null)
  const [dbError, setDbError] = useState<string | null>(null)
  const [views, setViews] = useState<ViewStats | null>(null)
  const [viewsError, setViewsError] = useState<string | null>(null)

  const [days, setDays] = useState(30)
  const [filters, setFilters] = useState<ViewFilters>({})
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [viewsLoading, setViewsLoading] = useState(false)
  /** Periodo de los datos en pantalla (mientras llega el nuevo se siguen viendo los anteriores) */
  const [shownDays, setShownDays] = useState(30)
  const request = useRef(0)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  /** Devuelve si se cargaron bien. Solo cuenta la última petición (al cambiar rápido de filtro). */
  const loadViews = useCallback(async () => {
    const id = ++request.current
    const current = () => alive.current && id === request.current
    setViewsLoading(true)
    try {
      const v = await fetchViewStats(days, filters)
      if (current()) { setViews(v); setShownDays(days); setViewsError(null) }
      return true
    } catch (e) {
      if (current()) setViewsError(missingMigration((e as Error).message))
      return false
    } finally {
      if (current()) setViewsLoading(false)
    }
  }, [days, filters])

  const loadUsage = useCallback(async () => {
    const [files, size] = await Promise.allSettled([storageUsedBytes(), fetchDbSize()])
    if (!alive.current) return false
    if (files.status === 'fulfilled') { setStorage(files.value); setStorageError(null) } else setStorageError((files.reason as Error).message)
    if (size.status === 'fulfilled') { setDb(size.value); setDbError(null) } else setDbError(missingMigration((size.reason as Error).message))
    return files.status === 'fulfilled' && size.status === 'fulfilled'
  }, [])

  /** Recarga todo. La hora solo avanza si todo se cargó bien. */
  const refresh = async () => {
    setRefreshing(true)
    const ok = await Promise.all([loadViews(), loadUsage()])
    if (!alive.current) return
    if (ok.every(Boolean)) setUpdatedAt(new Date())
    setRefreshing(false)
  }

  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; refresh() } else loadViews()
    // refresh solo en la primera carga; después, al cambiar periodo o filtros, basta con las visitas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadViews])

  const pick = (key: ViewFilterKey) => (value: string) => setFilters((f) => toggleFilter(f, key, value))
  const pickPeriod = (n: number) => {
    setDays(n)
    // "Hoy" es un solo día: un filtro por día de la semana no tendría sentido
    if (n === TODAY) setFilters(({ dow: _dow, ...rest }) => rest)
  }
  const isToday = shownDays === TODAY
  const active = Object.entries(filters) as [ViewFilterKey, string][]
  const filtered = hasFilters(filters)

  const series = useMemo(() => (views ? fillDays(views.by_day, shownDays) : []), [views, shownDays])
  const hours = useMemo(() => (views ? fillHours(views.by_hour) : []), [views])
  const weekdays = useMemo(() => (views ? fillWeekdays(views.by_weekday) : []), [views])
  const hourBars = (height?: string) => (
    <MiniBars title="Hora del día (hora peninsular)" data={hours} xKey="hour" idKey="hour" height={height}
      selected={filters.hour} onPick={pick('hour')} tick={(h) => `${h} h`} />
  )
  const change = views ? trend(views.total, views.prev_total) : null
  const risk = riskLevel({
    dbRatio: db === null ? null : db / DB_QUOTA_BYTES,
    storageRatio: storage === null ? null : storage / STORAGE_QUOTA_BYTES,
  })
  const R = RISK[risk]
  const loadingAll = storage === null && db === null && !storageError && !dbError

  return (
    <>
      <AdminHeader eyebrow="Sistema" title="Panel de control"
        action={
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:justify-end">
            <span className="text-xs text-muted" role="status">
              {refreshing ? 'Actualizando…' : updatedAt ? updatedText(updatedAt) : 'Sin actualizar'}
            </span>
            <button type="button" onClick={refresh} disabled={refreshing} className="btn-ghost border border-white/10">
              <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /> Actualizar métricas
            </button>
          </div>
        } />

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

        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
          <UsageBar id="usage-files" title="Almacenamiento de ficheros" icon={<HardDrive size={17} />}
            used={storage} quota={STORAGE_QUOTA_BYTES} warnAt={STORAGE_WARN_RATIO}
            error={storageError && 'No se pudo calcular el uso del almacenamiento.'}
            detail="ficheros adjuntos de proyectos y documentación" />
          <UsageBar id="usage-db" title="Base de datos" icon={<Database size={17} />}
            used={db} quota={DB_QUOTA_BYTES} error={dbError} detail="proyectos, notas, solicitudes y visitas" />
        </div>

        {/* Visitas de la web */}
        <section className="card p-4 sm:p-5" aria-labelledby="visits">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="visits" className="flex items-center gap-2 text-lg font-semibold">
              <Eye size={18} className="text-violet-soft" /> Visitas a la web
            </h2>
            <div className="flex rounded-control border border-white/10 p-1" role="group" aria-label="Periodo">
              {PERIODS.map((n) => (
                <button key={n} type="button" onClick={() => pickPeriod(n)} aria-pressed={days === n}
                  className={`min-h-8 rounded-lg px-3 text-sm transition-colors ${days === n ? 'bg-violet/15 text-ghost' : 'text-muted hover:text-ghost'}`}>
                  {n === TODAY ? 'Hoy' : `${n} días`}
                </button>
              ))}
            </div>
          </div>
          {filtered ? (
            <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Filtros activos">
              {active.map(([k, v]) => (
                <button key={k} type="button" onClick={() => pick(k)(v)} aria-label={`Quitar filtro ${FILTER_NAME[k]}: ${LABELS[k](v)}`}
                  className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-md bg-violet/15 px-2.5 text-xs text-ghost transition-colors hover:bg-violet/25">
                  <span className="text-muted">{FILTER_NAME[k]}</span> <span className="truncate">{LABELS[k](v)}</span> <X size={12} className="shrink-0" />
                </button>
              ))}
              <button type="button" onClick={() => setFilters({})} className="min-h-8 px-2 text-xs text-violet-soft hover:text-ghost">Limpiar</button>
            </div>
          ) : views && views.total > 0 && !viewsError && (
            <p className="mb-4 text-xs text-muted">Pulsa cualquier barra para filtrar todas las gráficas.</p>
          )}
          {viewsError ? (
            <StateMessage title="No se pudieron cargar las visitas" tone="error">{viewsError}</StateMessage>
          ) : !views ? (
            <StateMessage title="Cargando…" />
          ) : (
            <div className={`transition-opacity ${viewsLoading ? 'opacity-60' : ''}`} aria-busy={viewsLoading}>
              <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
                <Kpi label="Hoy" value={nf.format(isToday ? views.total : sumLast(series, 1))} />
                {shownDays > 7 && <Kpi label="7 días" value={nf.format(sumLast(series, 7))} />}
                {!isToday && (
                  <Kpi label={`${shownDays} días`} value={nf.format(views.total)}
                    hint={change === null ? undefined : `${change > 0 ? '+' : ''}${change} % frente a los ${shownDays} anteriores`} />
                )}
                {!filtered && views.by_country !== null && (
                  <Kpi label="Solicitudes" value={nf.format(views.leads)}
                    hint={views.total > 0 ? `${((views.leads / views.total) * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} % de las visitas` : undefined} />
                )}
                {!filtered && <Kpi label="Última visita" value={views.last_view ? dateTimeFmt.format(new Date(views.last_view)) : '—'} />}
              </div>

              {views.total === 0 && filtered ? (
                <p className="text-sm text-muted">Ninguna visita cumple estos filtros {isToday ? 'hoy' : `en los últimos ${shownDays} días`}.</p>
              ) : views.total === 0 && isToday && views.last_view ? (
                <p className="text-sm text-muted">Hoy todavía no ha habido visitas.</p>
              ) : views.total === 0 ? (
                <p className="text-sm text-muted">
                  Todavía no hay visitas registradas. Se empiezan a contar en cuanto la web publique el contador
                  (sin cookies ni datos personales: solo la página y el día).
                </p>
              ) : (
                <div className="grid gap-6 lg:grid-cols-3">
                  {isToday ? (
                    <div className="lg:col-span-2">{hourBars('h-48')}</div>
                  ) : (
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
                  )}
                  <div className="flex min-w-0 flex-col gap-6">
                    <Bars title="Páginas de entrada" mono selected={filters.path} onPick={pick('path')} rows={views.top.map((t) => ({ key: t.path, label: t.path, views: t.views }))} />
                    {views.services === null ? (
                      <p className="text-sm text-muted">
                        Para ver los servicios más vistos, ejecuta
                        <code className="mx-1 font-mono text-xs text-ghost">supabase/migrations/024_service_views.sql</code>
                        en Supabase.
                      </p>
                    ) : <Bars title="Servicios más vistos" rows={rowsOf(views.services, LABELS.service)} />}
                  </div>
                </div>
              )}

              {/* Quién visita: país, origen, dispositivo… (migración 014) */}
              {views.total > 0 && (views.by_country === null ? (
                <p className="mt-6 border-t border-white/5 pt-5 text-sm text-muted">
                  Para ver el país, el origen y el dispositivo de las visitas, ejecuta
                  <code className="mx-1 font-mono text-xs text-ghost">supabase/migrations/014_page_view_metrics.sql</code>
                  en Supabase.
                </p>
              ) : (
                <div className="mt-6 flex flex-col gap-6 border-t border-white/5 pt-5">
                  <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    <Bars title="Países" total={views.known.country} selected={filters.country} onPick={pick('country')} rows={rowsOf(views.by_country, LABELS.country)} />
                    <Bars title="Origen" total={views.known.referrer} selected={filters.referrer} onPick={pick('referrer')} rows={rowsOf(views.by_referrer, LABELS.referrer)} />
                    <Bars title="Dispositivo" total={views.known.device} selected={filters.device} onPick={pick('device')} rows={rowsOf(views.by_device, LABELS.device)} />
                    <Bars title="Navegador" total={views.known.browser} selected={filters.browser} onPick={pick('browser')} rows={rowsOf(views.by_browser, LABELS.browser)} />
                    <Bars title="Idioma del navegador" total={views.known.lang} selected={filters.lang} onPick={pick('lang')} rows={rowsOf(views.by_lang, LABELS.lang)} />
                    {!isToday && <MiniBars title="Día de la semana" data={weekdays} xKey="label" idKey="dow" selected={filters.dow} onPick={pick('dow')} />}
                  </div>
                  {!isToday && hourBars()}
                  <p className="text-xs text-muted">
                    Sin cookies, IP ni identificadores: solo categorías agregadas. Los porcentajes se calculan sobre las
                    visitas que tienen ese dato. Un servicio cuenta cuando alguien se detiene en él, una vez por visita, y no
                    suma al total de visitas.
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  )
}
