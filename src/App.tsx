import { lazy } from 'react'
import type React from 'react'
import { HashRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { AuthProvider } from './hooks/useAuth'
import { ProtectedRoute } from './components/ProtectedRoute'
import { Layout } from './components/Layout'
import { Login } from './pages/Login'
import { Splash } from './components/Splash'

/**
 * Tras un despliegue nuevo, una pestaña abierta con la versión anterior pide archivos que ya
 * no existen (404). En ese caso se recarga la página una vez para coger la versión nueva.
 */
const RELOAD_KEY = 'cloak-chunk-reload'
function lazyPage<T extends Record<string, unknown>>(load: () => Promise<T>, name: keyof T) {
  return lazy(async () => {
    try {
      const m = await load()
      try { sessionStorage.removeItem(RELOAD_KEY) } catch { /* sin almacenamiento */ }
      return { default: m[name] as React.ComponentType }
    } catch (err) {
      let already = false
      try { already = sessionStorage.getItem(RELOAD_KEY) === '1'; sessionStorage.setItem(RELOAD_KEY, '1') } catch { /* idem */ }
      if (!already) {
        window.location.reload()
        return new Promise<never>(() => {}) // la página se está recargando
      }
      throw err
    }
  })
}

const Dashboard = lazyPage(() => import('./pages/Dashboard'), 'Dashboard')
const Projects = lazyPage(() => import('./pages/Projects'), 'Projects')
const Services = lazyPage(() => import('./pages/Services'), 'Services')
const Kanban = lazyPage(() => import('./pages/Kanban'), 'Kanban')
const Leads = lazyPage(() => import('./pages/Leads'), 'Leads')
const Documentation = lazyPage(() => import('./pages/Documentation'), 'Documentation')
const Calendar = lazyPage(() => import('./pages/Calendar'), 'Calendar')
const Expenses = lazyPage(() => import('./pages/Expenses'), 'Expenses')
const Announcements = lazyPage(() => import('./pages/Announcements'), 'Announcements')
const Admin = lazyPage(() => import('./pages/Admin'), 'Admin')

/** Rutas antiguas (los avisos push ya enviados apuntan a #/solicitudes/<id>) */
function OldLeadRedirect() {
  const { id } = useParams()
  return <Navigate to={`/proyectos/solicitudes/${id}`} replace />
}

export default function App() {
  return (
    <AuthProvider>
      <Splash />
      <HashRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="proyectos" element={<Projects />} />
            <Route path="proyectos/solicitudes" element={<Leads />} />
            <Route path="proyectos/solicitudes/:id" element={<Leads />} />
            <Route path="proyectos/servicios" element={<Services />} />
            <Route path="solicitudes" element={<Navigate to="/proyectos/solicitudes" replace />} />
            <Route path="solicitudes/:id" element={<OldLeadRedirect />} />
            <Route path="servicios" element={<Navigate to="/proyectos/servicios" replace />} />
            <Route path="proyectos/kanban" element={<Kanban />} />
            <Route path="proyectos/notas" element={<Navigate to="/proyectos/kanban" replace />} />
            <Route path="notas" element={<Navigate to="/proyectos/kanban" replace />} />
            <Route path="documentacion" element={<Navigate to="/administracion/documentacion" replace />} />
            <Route path="administracion" element={<Admin />} />
            <Route path="calendario" element={<Calendar />} />
            <Route path="administracion/calendario" element={<Navigate to="/calendario" replace />} />
            <Route path="administracion/anuncios" element={<Announcements />} />
            <Route path="administracion/gastos" element={<Expenses />} />
            <Route path="administracion/documentacion" element={<Documentation />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
