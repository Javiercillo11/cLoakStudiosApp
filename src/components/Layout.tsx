import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Activity, Briefcase, CalendarDays, LayoutDashboard, LogOut, Menu, Smartphone, X } from 'lucide-react'
import { Wordmark } from './brand/Wordmark'
import { useAuth } from '../hooks/useAuth'
import { InstallAppDialog } from './InstallAppDialog'
import { useNewLeadsCount } from '../hooks/useLeads'
import { useProfile } from '../hooks/useProfile'
import { Avatar, ProfileDialog } from './ProfileDialog'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  // Proyectos incluye Solicitudes, Servicios y Kanban (selector dentro de la pantalla)
  { to: '/proyectos', label: 'Proyectos', icon: Briefcase, badge: 'leads' as const },
  // El panel de control incluye Anuncios, Gastos y Documentación (selector dentro de la pantalla)
  { to: '/administracion', label: 'Panel de control', icon: Activity },
  { to: '/calendario', label: 'Calendario', icon: CalendarDays },
]

export function Layout() {
  const { session, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [installOpen, setInstallOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const { profile, avatarUrl, signatureUrl, apply } = useProfile()
  const email = session?.user.email ?? ''
  const { pathname } = useLocation()
  useEffect(() => setOpen(false), [pathname])
  const newLeads = useNewLeadsCount() ?? 0

  const sidebar = (
    <div className="flex h-full flex-col gap-8 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <Wordmark />
      <nav aria-label="Principal" className="flex flex-col gap-1">
        {NAV.map(({ to, label, icon: Icon, end, badge }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 rounded-control px-3 py-2.5 text-sm transition-colors ${
                isActive ? 'bg-violet/10 text-ghost' : 'text-muted hover:bg-white/5 hover:text-ghost'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-violet" />}
                <Icon size={18} className={isActive ? 'text-violet-soft' : ''} />
                {label}
                {badge === 'leads' && newLeads > 0 && (
                  <span className="ml-auto min-w-5 rounded-full bg-[#EAB308]/20 px-1.5 py-0.5 text-center font-mono text-[11px] leading-none text-[#FDE047]"
                    aria-label={`${newLeads} ${newLeads === 1 ? 'nueva' : 'nuevas'}`}>
                    {newLeads > 99 ? '99+' : newLeads}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto border-t border-white/5 pt-4">
        <span className="eyebrow mb-1 block px-3">Sesión</span>
        <button type="button" onClick={() => { setOpen(false); setProfileOpen(true) }}
          className="group flex w-full items-center gap-3 rounded-control px-3 py-2 text-left transition-colors hover:bg-white/5"
          title="Tu perfil: foto, firma y token de GitHub">
          <Avatar url={avatarUrl} email={email} size={36} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-muted group-hover:text-ghost">{email}</span>
            <span className="block text-xs text-violet-soft">Ver perfil</span>
          </span>
        </button>
        <button type="button" onClick={() => { setOpen(false); setInstallOpen(true) }}
          className="mb-2 mt-1 flex w-full items-center gap-2 rounded-control px-3 py-2 text-left text-xs text-violet-soft transition-colors hover:bg-white/5">
          <Smartphone size={13} /> Instalar en el móvil
        </button>
        <button onClick={signOut} className="btn-ghost w-full justify-start px-3">
          <LogOut size={16} /> Cerrar sesión
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-full">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-white/5 bg-carbon lg:block">
        {sidebar}
      </aside>

      {/* Menú móvil: siempre montado para poder animar la entrada y la salida */}
      <div className={`fixed inset-0 z-40 lg:hidden ${open ? '' : 'pointer-events-none'}`} role="dialog" aria-modal={open}
        aria-label="Menú" aria-hidden={!open} {...(open ? {} : { inert: '' })}>
        <div onClick={() => setOpen(false)}
          className={`absolute inset-0 bg-black/60 transition-opacity duration-300 ease-out motion-reduce:transition-none ${open ? 'opacity-100' : 'opacity-0'}`} />
        <aside className={`absolute inset-y-0 left-0 w-[min(18rem,85vw)] border-r border-white/5 bg-carbon pt-[env(safe-area-inset-top)] shadow-2xl shadow-black/60 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          open ? 'translate-x-0' : '-translate-x-full'}`}>
          <button onClick={() => setOpen(false)} className="btn-icon absolute right-3 top-[calc(env(safe-area-inset-top)+1rem)]" aria-label="Cerrar menú">
            <X size={18} />
          </button>
          {sidebar}
        </aside>
      </div>

      <InstallAppDialog open={installOpen} onClose={() => setInstallOpen(false)} />
      <ProfileDialog open={profileOpen} email={email} profile={profile} avatarUrl={avatarUrl} signatureUrl={signatureUrl}
        onClose={() => setProfileOpen(false)} onSaved={apply} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/5 bg-obsidian px-4 py-3 pt-[max(0.75rem,calc(env(safe-area-inset-top)+0.5rem))] lg:hidden">
          <button onClick={() => setOpen(true)} className="btn-icon relative -ml-2"
            aria-label={newLeads > 0 ? `Abrir menú (${newLeads} ${newLeads === 1 ? 'solicitud nueva' : 'solicitudes nuevas'})` : 'Abrir menú'}>
            <Menu size={20} />
            {newLeads > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#EAB308]" aria-hidden />}
          </button>
          <Wordmark />
        </header>
        <main className="mx-auto w-full max-w-[var(--content-width)] flex-1 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
          <Suspense fallback={<p className="eyebrow">Cargando…</p>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
