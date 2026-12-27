/** Cifra destacada con su etiqueta */
export function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-control border border-white/5 bg-obsidian p-3 sm:p-4">
      <p className="eyebrow mb-1.5">{label}</p>
      <p className="font-display text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  )
}
