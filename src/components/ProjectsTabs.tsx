import type { ReactNode } from 'react'
import { Briefcase, Inbox, SquareKanban, Tag } from 'lucide-react'
import { SectionHeader, SectionTabs } from './SectionTabs'
import { useNewLeadsCount } from '../hooks/useLeads'

/** Selector Proyectos · Solicitudes · Servicios · Kanban */
export function ProjectsTabs() {
  const newLeads = useNewLeadsCount() ?? 0
  return (
    <SectionTabs label="Proyectos, solicitudes, servicios y kanban" tabs={[
      { to: '/proyectos', label: 'Proyectos', icon: Briefcase, end: true },
      { to: '/proyectos/solicitudes', label: 'Solicitudes', icon: Inbox, badge: newLeads },
      { to: '/proyectos/servicios', label: 'Servicios', icon: Tag },
      { to: '/proyectos/kanban', label: 'Kanban', icon: SquareKanban },
    ]} />
  )
}

/** Cabecera de las cuatro pantallas: título, selector y la acción propia de cada una */
export function ProjectsHeader({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return <SectionHeader eyebrow={eyebrow} title={title} action={action} tabs={<ProjectsTabs />} />
}
