# cLoak Studios App — gestor interno

Aplicación privada de **cLoak Studios** para llevar el día a día del estudio: solicitudes que llegan desde la web, proyectos, servicios y precios, tareas, documentación y métricas. Es una SPA instalable en el móvil (PWA), alojada en GitHub Pages, con los datos y el login en **Supabase**.

## Para qué sirve

- **Recibir solicitudes** del formulario de la web ([cLoakStudiosWeb](https://github.com/Javiercillo11/cLoakStudiosWeb)), con aviso push al móvil, y aceptarlas o rechazarlas.
- **Gestionar proyectos**: datos del cliente, estado, servicios y paquetes contratados, precio, descuentos, cargos adicionales, hitos de pago, enlaces y ficheros adjuntos.
- **Crear el repositorio de GitHub** del proyecto al aceptarlo.
- **Mantener el catálogo** de servicios y paquetes con sus precios.
- **Organizar tareas** en un tablero Kanban, ligadas o no a un proyecto, y guardar **documentación** organizada en secciones y carpetas.
- **Apuntar eventos** en un calendario propio, por día, semana o mes.
- **Ver las visitas de la web** y el uso de la base de datos y del almacenamiento.

Es de un solo usuario: el registro está desactivado y cada fila pertenece a su dueño.

## Índice

- [Tecnologías](#tecnologías)
- [Arquitectura](#arquitectura)
- [Pantallas](#pantallas)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Base de datos](#base-de-datos)
- [Puesta en marcha](#puesta-en-marcha)
- [Despliegue](#despliegue)
- [Docker](#docker)
- [PWA y avisos push](#pwa-y-avisos-push)
- [Visitas de la web](#visitas-de-la-web)
- [Marca](#marca)

## Tecnologías

| Capa | Tecnología | Uso |
|---|---|---|
| Interfaz | [React](https://react.dev) 18 + TypeScript 5.6 | SPA con páginas cargadas bajo demanda (`lazy`) |
| Rutas | React Router 6 (`HashRouter`) | Rutas con `#`, compatibles con GitHub Pages sin configuración de servidor |
| Estilos | [Tailwind CSS](https://tailwindcss.com) 3 + tokens CSS | Paleta, tipografías y radios del manual de marca |
| Arrastrar y soltar | [dnd kit](https://dndkit.com) | Tablero Kanban con ratón, táctil y teclado |
| Iconos y gráficas | lucide-react, Recharts | Iconografía y gráficas de Dashboard y Panel de control |
| Build | [Vite](https://vite.dev) 5 | Desarrollo y build estático en `dist/` |
| Backend | [Supabase](https://supabase.com) | Postgres, Auth, Storage, Realtime y Edge Functions |
| Edge Function | Deno + `web-push` | Avisos push de solicitudes nuevas |
| PWA | Web App Manifest + service worker propio | Instalación en el móvil y notificaciones |
| Integración | API REST de GitHub | Creación del repositorio de cada proyecto |
| Tests | [Vitest](https://vitest.dev) | Lógica de negocio |
| Hosting y CI/CD | GitHub Pages + GitHub Actions | Despliegue en cada push a `main` |

No hay servidor propio: el navegador habla directamente con Supabase y la seguridad está en la base de datos.

## Arquitectura

```mermaid
flowchart LR
  U[Usuario<br/>navegador o PWA] --> SPA[SPA React<br/>GitHub Pages]
  SPA -- "Auth · REST · Realtime · Storage" --> SB[(Supabase<br/>Postgres + RLS)]
  SPA -- "crear repo" --> GH[API de GitHub]
  WEB[Web pública<br/>cloakstudios.app] -- "rpc/submit_lead<br/>rpc/track_view<br/>rpc/track_service<br/>rpc/active_announcement<br/>rpc/check_discount_code" --> SB
  SB -- "webhook INSERT leads" --> EF[Edge Function<br/>notify-new-lead]
  EF -- "Web Push (VAPID)" --> SW[Service worker<br/>de la PWA]
  GA[GitHub Actions] -- "build + deploy" --> SPA
```

### Cliente

- **Arranque** (`src/main.tsx`, `src/App.tsx`): registra la PWA y monta `AuthProvider`, la pantalla de carga y el router. Todas las rutas salvo `/login` pasan por `ProtectedRoute`.
- **Sesión** (`src/hooks/useAuth.tsx`, `src/lib/supabase.ts`): login con email y contraseña de Supabase Auth. «Recuérdame» decide si el token se guarda en `localStorage` o solo en `sessionStorage`.
- **Datos** (`src/hooks/useTable.ts`): un hook genérico de CRUD sobre una tabla de Supabase; las pantallas lo usan directamente. Las solicitudes llegan además en tiempo real (`useLeads.ts`, Supabase Realtime).
- **Lógica de negocio** (`src/lib/`): funciones con tests —precios y descuentos (`pricing`), hitos de pago (`milestones`), validación de adjuntos (`attachments`), solicitudes (`leads`), enlaces (`links`), perfil, push, GitHub y métricas (`admin`), gastos (`expenses`), material adicional (`materials`), tablero Kanban (`kanban`), calendario (`calendar`), anuncios (`announcements`) y códigos de descuento (`discountCodes`)—. Los componentes pintan y llaman a estas funciones.
- **Despliegues sin cortes**: si una pestaña abierta con la versión anterior pide un archivo que ya no existe, la página se recarga una vez para coger la nueva (`lazyPage` en `App.tsx`).

### Seguridad

- **RLS en todas las tablas**: cada fila lleva `user_id` y la política `owner_all` solo deja ver y tocar las propias.
- **La clave `anon` es pública por diseño**: va dentro del JavaScript. Nunca se usa la `service_role` en el cliente; solo la tiene la Edge Function, dentro de Supabase.
- **Entrada desde la web acotada**: los usuarios anónimos no tienen acceso a ninguna tabla. Solo pueden ejecutar cinco funciones `security definer`: `check_discount_code` (dice si un código vale, sin revelar el %), `active_announcement` (devuelve el anuncio activo), `submit_lead` (valida, resuelve el código de descuento, descarta bots con un honeypot y limita a 20 solicitudes por hora), `track_view` (3000 visitas por hora) y `track_service` (6000 servicios vistos por hora).
- **Adjuntos en un bucket privado** de Storage, con políticas por usuario y límite de 20 MB por fichero.
- **Token de GitHub** guardado en `profiles`, legible solo por su dueño; la app no lo muestra una vez guardado.
- **Webhook de solicitudes** autenticado con un secreto compartido.

## Pantallas

| Ruta | Pantalla | Contenido |
|---|---|---|
| `#/login` | Login | Acceso con email y contraseña |
| `#/` | Dashboard | KPIs y aviso de almacenamiento |
| `#/proyectos` | Proyectos | Listado, ficha, condiciones contractuales, hitos de pago, adjuntos y enlaces |
| `#/proyectos/solicitudes` | Solicitudes | Solicitudes de la web: estado, detalle y conversión en proyecto |
| `#/proyectos/servicios` | Servicios | Catálogo de servicios, paquetes con descuento y material adicional |
| `#/proyectos/kanban` | Kanban | Tablero de tareas con columnas propias, colores, prioridad, fecha fin, objetivos, notas de seguimiento y proyecto opcional; las notas de los proyectos también salen aquí |
| `#/administracion` | Panel de control | Uso de Supabase y visitas de la web, con periodo y filtros |
| `#/administracion/calendario` | Calendario | Eventos con título, descripción, lugar, color y hora (o todo el día), en vista de día, semana o mes |
| `#/administracion/anuncios` | Anuncios | Anuncios de la web con fechas y códigos de descuento sueltos, que se habilitan o deshabilitan |
| `#/administracion/gastos` | Gastos | Registro de gastos con resumen por mes y tienda |
| `#/administracion/documentacion` | Documentación | Secciones con carpetas y ficheros |

El perfil (foto, firma y token de GitHub) se abre desde «Sesión», en el menú.

## Estructura del repositorio

```
src/
  main.tsx · App.tsx   arranque y rutas
  pages/               una pantalla por archivo
  components/          diálogos, editores, layout y piezas de interfaz
  hooks/               useAuth, useTable (CRUD genérico), useLeads (tiempo real), useProfile
  lib/                 lógica de negocio con sus tests (*.test.ts), cliente de Supabase y tipos
  styles/              tokens de marca y estilos globales
public/
  manifest.webmanifest · sw.js · iconos
supabase/
  schema.sql           esquema base: tablas, RLS, funciones y bucket de Storage
  migrations/          cambios posteriores, numerados
  functions/notify-new-lead/   Edge Function de los avisos push
  seed_ejemplos.sql    datos de ejemplo
.github/workflows/deploy.yml
```

## Base de datos

Postgres en Supabase. Todas las tablas tienen RLS activado.

| Tabla | Contenido |
|---|---|
| `projects` | Proyectos: cliente, contacto, estado, pago, precio, descuento, cargos e hitos (`jsonb`), enlaces |
| `services`, `project_services` | Catálogo de servicios y los contratados en cada proyecto |
| `service_packages`, `package_services`, `project_packages` | Paquetes de servicios con descuento y los contratados en cada proyecto |
| `notes` | Tareas del Kanban y notas de proyecto (son las mismas filas), opcionalmente ligadas a un proyecto |
| `task_notes` | Notas de seguimiento dentro de cada tarea |
| `kanban_columns` | Columnas del Kanban; al borrar una, sus tareas quedan sin columna |
| `calendar_events` | Eventos del calendario, en hora local; sin horas = todo el día |
| `doc_sections`, `doc_folders` | Secciones y carpetas de Documentación |
| `attachments` | Metadatos de los ficheros; el contenido va en el bucket privado `attachments` |
| `leads` | Solicitudes que llegan desde la web |
| `materials`, `project_materials` | Material adicional y su cantidad en cada proyecto |
| `expenses` | Gastos del estudio |
| `announcements` | Anuncios de la web; los carteles van en el bucket público `announcements` |
| `discount_codes` | Códigos de descuento sin fecha. `submit_lead` guarda en `leads` el código y su % (0 si no era válido) |
| `push_subscriptions` | Dispositivos con los avisos activados |
| `page_views` | Visitas de la web, sin IP ni identificadores |
| `service_views` | Servicios vistos en la web, aparte de las visitas |
| `profiles` | Foto, firma y token de GitHub del usuario |

Funciones principales: `submit_lead`, `track_view` y `track_service` (entrada desde la web, ejecutables por `anon`), `page_views_stats`, `service_views_stats` y `admin_db_size` (Panel de control), `attachments_total_size` (cuota de almacenamiento) y varias de validación de los campos `jsonb`.

`schema.sql` contiene el esquema hasta la migración 007; las migraciones `008` a `025` se aplican después, a mano, en el SQL Editor.

## Puesta en marcha

### 1. Configurar Supabase (una sola vez)

1. Crea un proyecto en [supabase.com](https://supabase.com) (vale el plan gratuito).
2. **SQL Editor** → ejecuta [`supabase/schema.sql`](supabase/schema.sql) y después, en orden, las migraciones `008` a `025` de [`supabase/migrations/`](supabase/migrations). Si la base de datos ya existía, ejecuta solo las migraciones que falten.
3. **Authentication → Sign In / Providers** → desactiva *Allow new users to sign up*.
4. **Authentication → Users → Add user** → crea tu usuario (email y contraseña). Son tus credenciales de acceso.
5. **Project Settings → API** → copia la *Project URL* y la *anon public key*.

### 2. Desarrollo local

Crea un archivo `.env` en la raíz:

```
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key
```

Variables opcionales:

```
VITE_VAPID_PUBLIC_KEY=...   # clave pública de los avisos push
VITE_MAX_FILE_MB=20         # tamaño máximo por fichero (el bucket limita a 20 MB)
VITE_STORAGE_QUOTA_MB=1024  # cuota de almacenamiento; el Dashboard avisa al superar el 80 %
```

```bash
npm install
npm run dev       # servidor de desarrollo
npm test          # pruebas de la lógica (Vitest)
npm run build     # comprobación de tipos + build en dist/
npm run preview   # sirve dist/
```

## Despliegue

Se publica en **GitHub Pages** con el workflow [`deploy.yml`](.github/workflows/deploy.yml): en cada push a `main` instala dependencias (Node 20), compila con las variables del repositorio y publica `dist/` en `https://<usuario>.github.io/cLoakStudiosApp/`.

Configuración (una sola vez):

1. **Settings → Secrets and variables → Actions**:
   - *Secrets*: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
   - *Variables*: `VITE_VAPID_PUBLIC_KEY`.
2. **Settings → Pages → Source: GitHub Actions**.
3. En Supabase → **Authentication → URL Configuration**, añade la URL publicada como *Site URL*.

Si cambias el nombre del repositorio, actualiza `base` en `vite.config.ts`, las rutas de `public/manifest.webmanifest` y las de los iconos en `index.html`.

La Edge Function se despliega aparte, con el CLI de Supabase (ver [avisos push](#pwa-y-avisos-push)).

## Docker

El proyecto **no usa Docker**. El frontend es una carpeta de archivos estáticos que sirve GitHub Pages, y todo lo que tiene estado (base de datos, autenticación, ficheros, funciones) es un servicio gestionado de Supabase. En local basta con Node y un proyecto de Supabase.

## PWA y avisos push

**Instalación.** La app se instala desde «Sesión», en el menú. Piezas: `public/manifest.webmanifest`, `public/sw.js` y `src/lib/pwa.ts`. El service worker solo se registra en producción y solo cachea la interfaz (páginas: red primero; estáticos con hash: caché primero); los datos de Supabase van siempre a la red. Si cambias `sw.js`, sube la versión de `CACHE` para que los dispositivos descarguen la nueva.

**Avisos.** Cada solicitud nueva envía una notificación a los dispositivos que los hayan activado (botón «Activar avisos en este dispositivo» en Solicitudes). En iPhone solo funciona con la app instalada en la pantalla de inicio (iOS 16.4 o superior).

Recorrido: la web inserta en `leads` → un Database Webhook llama a la Edge Function [`notify-new-lead`](supabase/functions/notify-new-lead/index.ts) → esta envía el aviso por Web Push a cada suscripción de `push_subscriptions` y borra las caducadas → el service worker muestra la notificación y, al pulsarla, abre la solicitud.

Configuración (una sola vez):

1. Genera un par de claves VAPID (por ejemplo con `npx web-push generate-vapid-keys`).
2. **Edge Functions → Secrets**: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:…`) y `LEAD_WEBHOOK_SECRET` (cadena aleatoria larga). La clave pública es la misma que `VITE_VAPID_PUBLIC_KEY`.
3. Despliega la función sin verificación JWT (se autentica con el secreto del webhook):
   ```sh
   npx supabase login
   npx supabase functions deploy notify-new-lead --no-verify-jwt --project-ref <ref-del-proyecto>
   ```
4. **Database → Webhooks → Create a new hook**: tabla `leads`, evento *Insert*, tipo *Supabase Edge Functions*, función `notify-new-lead`, método POST, timeout 5000 ms y cabecera `x-webhook-secret: <LEAD_WEBHOOK_SECRET>`.

Si se cambian las claves VAPID, cada dispositivo debe volver a activar los avisos.

## Visitas de la web

La web llama a `rpc/track_view` una vez por página cargada (la de entrada: al recorrerla no se vuelve a contar), sin cookies ni datos personales. No cuenta en desarrollo, en navegadores automatizados ni con *Do Not Track*.

Cada visita guarda la ruta, la hora y categorías agregadas: país (cabecera `cf-ipcountry`, sin guardar la IP), dominio de origen, tipo de dispositivo, navegador e idioma. El panel de control las muestra con el reparto por hora y día de la semana, la comparación con el periodo anterior y la conversión a solicitudes.

Aparte, la web llama a `rpc/track_service` cuando alguien se detiene dos segundos en un servicio, una vez por servicio y carga. Sale en «Servicios más vistos», con el mismo periodo y filtros, y no suma al total de visitas.

## Marca

Tokens en `src/styles/tokens.css` (paleta, tipografías y radios del manual de marca), reflejados en `tailwind.config.ts`. Tipografías: Space Grotesk, Inter, Plus Jakarta Sans y JetBrains Mono (Google Fonts).

El material de marca (`cLoak Studios/`) es privado y no se versiona. De ahí salen `public/logo-mark.png`, los favicons y los iconos de la PWA.
