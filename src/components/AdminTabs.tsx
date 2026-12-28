import type { ReactNode } from 'react'
import { BookOpen, CalendarDays, Gauge, Megaphone, Receipt } from 'lucide-react'
import { SectionHeader, SectionTabs } from './SectionTabs'

const TABS = [
  { to: '/administracion', label: 'Sistema', icon: Gauge, end: true },
  { to: '/administracion/calendario', label: 'Calendario', icon: CalendarDays },
  { to: '/administracion/anuncios', label: 'Anuncios', icon: Megaphone },
  { to: '/administracion/gastos', label: 'Gastos', icon: Receipt },
  { to: '/administracion/documentacion', label: 'Documentación', icon: BookOpen },
]

/** Cabecera de Sistema · Calendario · Anuncios · Gastos · Documentación: título, selector y la acción propia de cada una */
export function AdminHeader({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return <SectionHeader eyebrow={eyebrow} title={title} action={action}
    tabs={<SectionTabs label="Panel de control" tabs={TABS} />} />
}
