import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { PageHeader } from './PageHeader'

export type SectionTab = { to: string; label: string; icon: LucideIcon; end?: boolean; badge?: number }

/** Selector entre pantallas hermanas (cada opción es una ruta, así funcionan atrás/adelante y los avisos push) */
export function SectionTabs({ tabs, label }: { tabs: SectionTab[]; label: string }) {
  const ref = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  // En pantallas estrechas el selector se desplaza: la opción activa siempre queda a la vista
  useLayoutEffect(() => {
    const nav = ref.current
    const on = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (nav && on) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2
  }, [pathname])
  return (
    <nav ref={ref} aria-label={label}
      className="no-scrollbar flex min-w-0 max-w-full overflow-x-auto rounded-control border border-white/10 bg-carbon p-1">
      {tabs.map(({ to, label, icon: Icon, end, badge }) => (
        <NavLink key={to} to={to} end={end}
          className={({ isActive }) =>
            `relative flex min-h-9 flex-auto shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[calc(var(--radius-control)-4px)] px-3 text-sm transition-colors duration-200 ${
              isActive ? 'bg-violet/15 text-ghost' : 'text-muted hover:bg-white/5 hover:text-ghost'}`}>
          {({ isActive }) => (
            <>
              <Icon size={15} className={isActive ? 'text-violet-soft' : ''} aria-hidden />
              {label}
              {!!badge && badge > 0 && (
                <span className="min-w-5 rounded-full bg-[#EAB308]/20 px-1.5 py-0.5 text-center font-mono text-[11px] leading-none text-[#FDE047]"
                  aria-label={`${badge} ${badge === 1 ? 'nueva' : 'nuevas'}`}>
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

/** Cabecera con título, selector y la acción propia de cada pantalla */
export function SectionHeader({ eyebrow, title, action, tabs }: { eyebrow: string; title: string; action?: ReactNode; tabs: ReactNode }) {
  return (
    <PageHeader eyebrow={eyebrow} title={title}
      action={
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:max-w-full sm:flex-row-reverse sm:flex-wrap sm:items-center">
          {tabs}
          {action}
        </div>
      } />
  )
}
