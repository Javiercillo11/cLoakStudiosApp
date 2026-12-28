export type ProjectStatus = 'nuevo' | 'en_desarrollo' | 'desplegado'

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  nuevo: 'Nuevo',
  en_desarrollo: 'En desarrollo',
  desplegado: 'Desplegado',
}
export const STATUSES = Object.keys(STATUS_LABEL) as ProjectStatus[]

export interface Service {
  id: string
  name: string
  description: string
  icon: string
  price: number
  created_at: string
}

export type PaymentMethod = 'efectivo' | 'bizum' | 'transferencia'

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  bizum: 'Bizum',
  transferencia: 'Transferencia',
}
export const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]

/** Hito de pago (se guarda en projects.payment_milestones, jsonb). */
export interface PaymentMilestone {
  id: string
  description: string
  /** Porcentaje del precio total, con 2 decimales como máximo. */
  percentage: number
  /** Fecha prevista (YYYY-MM-DD) o null */
  dueDate: string | null
  paid: boolean
  /** Momento en que se marcó como pagado (ISO) */
  paidAt?: string | null
}

/** Cargo adicional del proyecto (dietas, kilometraje…), en projects.extra_charges (jsonb) */
export interface ExtraCharge {
  id: string
  description: string
  /** Importe en euros, > 0 */
  amount: number
}

export interface Project {
  id: string
  client_name: string
  business_name: string
  description: string
  status: ProjectStatus
  created_at: string
  updated_at: string
  project_services: { service_id: string }[]
  /** Paquetes contratados (migración 013) */
  project_packages: { package_id: string }[]
  /** Material adicional con su cantidad (migración 015). Suma al precio: cantidad × precio por unidad. */
  project_materials?: ProjectMaterial[]
  // Contacto
  phone: string
  province: string
  city: string
  postal_code: string
  address: string
  // Condiciones contractuales
  payment_method: PaymentMethod | null
  payment_milestones: PaymentMilestone[]
  /** Precio final calculado: (servicios + cargos) − descuento. No se edita a mano. */
  total_price: number
  extra_charges: ExtraCharge[]
  /** % de descuento sobre servicios + cargos (0–100, 2 decimales) */
  discount_pct: number
  /** Código con el que se aplicó; '' si se puso a mano (migración 021) */
  discount_code?: string
  // Enlaces ('' si no hay)
  repo_url: string
  prod_url: string
}

/** Paquete de servicios: varios servicios con un % de descuento sobre su suma */
export interface ServicePackage {
  id: string
  name: string
  discount_pct: number
  created_at: string
  package_services: { service_id: string }[]
}

/** Material adicional del catálogo (QR, NFC, tarjetas…) */
export interface Material {
  id: string
  name: string
  description: string
  icon: string
  /** Precio por unidad en € (migración 017) */
  price: number
  created_at: string
}

export interface ProjectMaterial {
  material_id: string
  quantity: number
}

/** Color del contador sobre un cartel */
export type Ink = 'dark' | 'light'

/** Anuncio de la web (migración 018) */
export interface Announcement {
  id: string
  name: string
  code: string
  discount_pct: number
  starts_at: string
  ends_at: string
  /** Rutas en el bucket público "announcements" */
  image_pc: string
  image_mobile: string
  ink_pc: Ink
  ink_mobile: Ink
  created_at: string
}

/** Código de descuento sin fecha (migración 019) */
export interface DiscountCode {
  id: string
  /** Siempre en mayúsculas */
  code: string
  discount_pct: number
  enabled: boolean
  created_at: string
}

export interface Expense {
  id: string
  name: string
  store: string
  quantity: number
  /** Precio total pagado (€). La cantidad es informativa: no lo multiplica, pese al nombre de la columna. */
  unit_price: number
  /** Día del gasto (YYYY-MM-DD) */
  spent_on: string
  created_at: string
}

/** Carpeta (un nivel) dentro de una sección de Documentación */
export interface DocFolder {
  id: string
  section_id: string
  name: string
  position: number
  created_at: string
}

export interface Profile {
  user_id: string
  avatar_path: string | null
  signature_path: string | null
  github_token: string
  updated_at: string
}

export interface DocSection {
  id: string
  title: string
  description: string
  position: number
  created_at: string
  updated_at: string
}

export interface Attachment {
  id: string
  project_id: string | null
  section_id: string | null
  /** Carpeta dentro de la sección (null = raíz) */
  folder_id?: string | null
  file_name: string
  storage_path: string
  mime_type: string
  size: number
  uploaded_at: string
}

export type NoteColor = 'violet' | 'lavender' | 'amber' | 'emerald' | 'rose' | 'sky'

export type Priority = 'baja' | 'media' | 'alta' | 'urgente'

export interface Objective {
  id: string
  text: string
  done: boolean
}

/** Nota de seguimiento dentro de una tarea del Kanban */
export interface TaskNote {
  id: string
  task_id: string
  content: string
  created_at: string
}

/** Nota de un proyecto y, a la vez, tarjeta del tablero Kanban */
export interface Note {
  id: string
  project_id: string | null
  title: string
  content: string
  color: NoteColor
  priority: Priority
  objectives: Objective[]
  /** Fecha fin (YYYY-MM-DD) */
  due_date: string | null
  /** Columna del tablero (null = sin columna) */
  column_id: string | null
  position: number
  created_at: string
}

export interface KanbanColumn {
  id: string
  name: string
  position: number
  created_at: string
}

/** Evento del calendario. Fechas YYYY-MM-DD y horas HH:MM[:SS], en hora local; sin horas = todo el día */
export interface CalendarEvent {
  id: string
  title: string
  description: string
  location: string
  color: NoteColor
  start_date: string
  start_time: string | null
  /** Último día, incluido */
  end_date: string
  end_time: string | null
  created_at: string
}

// ───────────── Solicitudes de la web (tabla leads) ─────────────

export type LeadStatus = 'nuevo' | 'contactado' | 'convertido' | 'descartado'

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  nuevo: 'Nueva',
  contactado: 'Contactada',
  convertido: 'Convertida',
  descartado: 'Descartada',
}
export const LEAD_STATUSES = Object.keys(LEAD_STATUS_LABEL) as LeadStatus[]

export type LeadService = 'web' | 'app' | 'qr' | 'otro'

/** Mismos textos que el formulario de la web (SERVICE_LABELS) */
export const LEAD_SERVICE_LABEL: Record<LeadService, string> = {
  web: 'Página web para negocio',
  app: 'Aplicación de gestión',
  qr: 'QR para reseñas',
  otro: 'Otro / No estoy seguro',
}

/** Respuesta propia del servicio, en el orden del formulario */
export interface LeadDetail {
  label: string
  value: string
}

export interface Lead {
  id: string
  created_at: string
  updated_at: string
  status: LeadStatus
  service: LeadService
  name: string
  business: string
  email: string
  phone: string
  message: string
  details: LeadDetail[]
  /** Código escrito en el formulario ('' si no hay) y el % que valía al recibirlo: 0 = no era válido (migración 019) */
  discount_code?: string
  discount_pct?: number
  project_id: string | null
}
