import type { ReactNode } from 'react'
import { BookOpen, Gauge } from 'lucide-react'
import { SectionHeader, SectionTabs } from './SectionTabs'

const TABS = [
  { to: '/administracion', label: 'Sistema', icon: Gauge, end: true },
  { to: '/administracion/documentacion', label: 'Documentación', icon: BookOpen },
]

/** Cabecera de Administración · Documentación: título, selector y la acción propia de cada una */
export function AdminHeader({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return <SectionHeader eyebrow={eyebrow} title={title} action={action}
    tabs={<SectionTabs label="Administración y documentación" tabs={TABS} />} />
}
