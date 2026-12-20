# Arquitectura UX/UI — Agencia Pugblicidad (`cotizador_pugblicidad`)

> **Estado:** Fase 1 — Especificación de diseño (sin cambios de código).
> **Base visual:** Tema oscuro industrial existente en [`src/presentation/styles.css`](../src/presentation/styles.css), CSS nativo sin Tailwind ni CDNs externos (funciona 100 % offline tras compilar).
> **Regla de oro:** Reutilizar sin reescribir `CotizadorView`, `CostsView`, `TallerView`, `ClientView`, `PrintView`, `ViewportController`, `ToastView`, `ThreeSignRenderer` y `SignModelBuilder`.

---

## 0. Sistema de diseño e identidad visual existente

Todos los nuevos componentes heredan estrictamente los tokens `:root` ya definidos en `src/presentation/styles.css`:

| Token CSS | Valor | Uso en vistas existentes y nuevas |
| :--- | :--- | :--- |
| `--bg` | `#111111` | Fondo principal (`html, body`, inputs `.inp`, tiles `.tv-tile`, `#viewport-shell`) |
| `--card` | `#1a1a1a` | Tarjetas `.card`, contenedor `.tabs`, hero/módulos de Landing y modales |
| `--panel` | `#242424` | Botones secundarios `.btn-ghost`, `.btn-mini`, `.job-btn`, estados hover |
| `--border` | `#2e2e2e` | Bordes de tarjetas, topbar, divisores `.divider`, tablas y campos |
| `--text` | `#ffffff` | Títulos, valores destacados y texto principal |
| `--text-soft` | `#d4d4d8` | Textos de lectura, descripciones de servicios y etiquetas secundarias |
| `--muted` | `#a1a1aa` | Metadatos, labels `.lbl`, placeholders, subtítulos y notas de estado |
| `--accent` | `#ff6b00` | Naranja Pug: CTA primario, pestaña activa `.is-active`, bordes `.card-accent`, indicadores de progreso |
| `--accent-light` | `#ff8533` | Hover de `.btn-primary` |
| `--good` / `--good-bg` | `#34d399` / `rgba(16, 185, 129, 0.14)` | Estados completados (`completado`, `lista`, `entregada`), badge de guardado, conexión API online |
| `--warn` | `#fcd34d` | Estados `en_progreso`, alertas de prioridad `alta`, aviso de modo estático/offline |
| `--sky` | `#7dd3fc` | Badges informativos de rol, etapa técnica o filtros activos |
| `--danger` | `#f87171` | Errores de validación/login, prioridad `urgente`, acciones destructivas |
| `--radius` / `--radius-sm` | `14px` / `10px` | Tarjetas/contenedores y controles/inputs respectivamente |
| Tipografía | `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` | Sans-serif del sistema, sin descargas externas |

### Patrones de composición y responsive
- **Contenedor:** `.content` (`max-width: 1540px`, padding `16px 20px 28px`) y `.topbar` sticky con `backdrop-filter: blur(12px)`.
- **Breakpoints existentes:** `<= 1240px` (pasa `.layout-3`, `.layout-taller` y `.costs-grid` a una columna) y `<= 860px` (`.stats` y `.grid-5` a 2 columnas, `.grid-3` a 1 columna, oculta `.vp-tag .hint`).
- **Impresión:** `@media print` oculta `#app-shell` y `#toasts`, dejando únicamente `#print-sheet` (`PrintView`). Las vistas nuevas deben quedar dentro de `#app-shell > main.content` para respetar esta regla automáticamente.
- **Convenciones de marca:** Mantener el isotipo SVG actual en `.brand-logo`, `#brand-name` y el `.pill` contextual al lado del título (cambia dinámicamente según el espacio activo: `TALLER VISUAL`, `CONSULTA`, `EQUIPO`, `TALLER`, `ADMIN · 3D`).

---

## 1. Arquitectura de información y mapa de navegación

La aplicación se divide estrictamente en **3 espacios/contextos aislados** según el estado de autenticación (`session.user`) y el rol (`session.user.rolCodigo`). No existe navegación mezclada entre espacios ni rutas privilegiadas visibles sin sesión válida.

| Espacio / Contexto | Quién accede | Vistas / Tabs (`TabId`) | Ruta sugerida (hash/URL opcional) | Acceso a costos/márgenes |
| :--- | :--- | :--- | :--- | :--- |
| **1. Público** | Visitantes y clientes con código | `inicio` (`LandingView`), `consulta` (`ClientLookupView` + `ClientView` read-only), `login` (`LoginView`) | `#/inicio`, `#/consulta`, `#/acceso` | **Nunca** |
| **2. Taller Operativo** | Trabajadores autenticados con rol operativo (`es_admin = 0`) | `operaciones` (`OperationsPanelView` en modo **Mi Bandeja**), `taller` (`TallerView` reutilizado) | `#/bandeja`, `#/taller` | **Nunca** |
| **3. Administrador** | Rol `administrador` (`es_admin = 1`) | `operaciones` (`OperationsPanelView` en modo **Tablero Admin**), `cotizador` (`CotizadorView`), `cliente` (`ClientView`), `taller` (`TallerView`), `costos` (`CostsView` + catálogo SQLite `materiales`) | `#/admin`, `#/cotizador`, `#/cliente`, `#/taller`, `#/costos` | **Sí** |

### Reglas de aislamiento y guardas de vista
- **Inicio por defecto:** Al abrir la app sin sesión, `state.tab` inicia en `inicio` (`LandingView`), no en `cotizador`. Si se abre en despliegue estático (sin API), el usuario sigue pudiendo explorar la landing y ver el estado informativo en consulta/login.
- **Deep-link de consulta:** Si la URL trae `?codigo=CMD-2026-0001` (o `#/consulta/CMD-2026-0001`), el cliente cae directo en `consulta` y dispara la búsqueda de esa comanda individual.
- **Guardas en cliente + backend:** Ocultar pestañas en la navbar es solo UX; la autorización real la impone la API por token de sesión (`sesiones`). Si una respuesta devuelve `401`, el frontend limpia la sesión, notifica con `ToastView` y redirige a `login`. Si `403`, bloquea la acción y muestra mensaje claro sin filtrar datos.
- **Aislamiento de `ViewportController`:** El `#viewport-shell` se monta únicamente en los slots `#slot-cotizador`, `#slot-cliente` y `#slot-taller`. Cuando el usuario está en `inicio`, `consulta` (sin modelo 3D), `login`, `operaciones` o `costos`, el visor WebGL permanece desmontado/oculto y no consume GPU innecesaria ni interfiere con el layout.

---

## 2. Navbar dinámico por rol

La barra superior `.topbar` conserva la estructura `<header class="topbar"> → .brand + <nav class="tabs">`. El `<nav class="tabs">` renderiza **únicamente** los botones permitidos para el contexto actual y añade un chip discreto con el usuario/rol activo cuando hay sesión.

| Contexto / Rol | Botones en `.tabs` (orden exacto) | Notas de permiso y estado |
| :--- | :--- | :--- |
| **Público** *(sin sesión)* | `Inicio` · `Consultar Comanda` · `Acceso Equipo` | `Inicio` (`#tab-btn-inicio`), `Consultar Comanda` (`#tab-btn-consulta`), `Acceso Equipo` (`#tab-btn-login`). Sin enlaces a Cotizador, Taller ni Costos. |
| **Operativo (Taller)** *(8 roles nombrados + nota 9.ª plaza)* | `Mi Bandeja ([Rol])` · `Modo Taller 3D` · `Cerrar sesión` | Muestra el badge del trabajador/rol activo. `Atención al cliente` habilita además el botón interno `+ Nueva Comanda (sin costos)` dentro de su bandeja. |
| **Administrador** *(`administrador`)* | `Tablero & Comandas` · `Cotizador 3D` · `Vista Cliente` · `Modo Taller` · `Costos & Materiales` · `Cerrar sesión` | Mantiene los IDs existentes `#tab-btn-cotizador`, `#tab-btn-cliente`, `#tab-btn-taller` y `#tab-btn-costos`. Añade `#tab-btn-operaciones` y `#tab-btn-logout`. |

### Roles de Taller contemplados (esquema SQLite `roles`)

1. `atencion_cliente` — **Atención al cliente** (`puede_crear_comandas = 1`, `puede_ver_costos = 0`): puede crear comandas operativas y registrar adjuntos/resumen público **sin visualizar costos, márgenes ni precios unitarios**.
2. `disenador` — **Diseñador** (`orden_flujo`): recepción de artes, vectorización SVG, planos y vistas previas.
3. `plotter` — **Plotter**: corte de vinilo, rotulación, stickers y preparación de láminas.
4. `dtf` — **DTF**: impresión textil/DTF, curado y entrega a empaque.
5. `fabricador` — **Fabricador**: corte ACM/acrílico, fajas 3D, soldadura de bastidor y armado de cajas/neón.
6. `armador` — **Armador**: ensamblaje eléctrico LED/fuentes, acabados y control de calidad.
7. `instalador` — **Instalador**: salida a obra, montaje en sitio y registro de entrega.
8. `ayudante_auxiliar` — **Ayudante / Auxiliar**: soporte transversal de taller, logística, limpieza y empaque.

> **Nota sobre la 9.ª plaza:** El esquema `server/src/db/schema.sql` define 9 códigos de rol en total: los **8 roles operativos nombrados** arriba más `administrador` (plaza de dirección/gestión total). **Confirmar con negocio antes de Fase 2** si la «9.ª plaza» mencionada en el equipo corresponde al propio `administrador` o a un 9.º trabajador/rol operativo adicional (ej. un segundo ayudante o un rol nuevo en `roles.codigo`). La UI de `OperationsPanelView` no hardcodea el conteo: renderiza dinámicamente las filas que devuelva la API (`/api/roles` o `/api/dashboard`).

---

## 3. Flujos de usuario

```mermaid
flowchart LR
  subgraph PUB["Espacio Público"]
    LAND["LandingView (Inicio)\nServicios · 4 pasos · CTAs"]
    LOOK["ClientLookupView\nBuscar por código (ej. CMD-2026-0001)"]
    CL_RO["ClientView (solo lectura)\nSi tiene especificacion_3d_json\nPrecio oculto por defecto"]
    LOGIN["LoginView (Acceso Equipo)\nValidación real en SQLite"]
  end

  subgraph OPS["Espacio Taller Operativo"]
    INBOX["OperationsPanelView\nMi Bandeja ([Rol])"]
    CREATE_SC["Creador sin costos\n(solo atencion_cliente)"]
    TALLER_OP["TallerView (reutilizado)\nLista técnica · Eléctrico · Checklist"]
  end

  subgraph ADM["Espacio Administrador"]
    DASH["OperationsPanelView\nTablero & Comandas + Auditoría"]
    COT["CotizadorView (reutilizado)\n3D + Cesta + Crear comanda"]
    CL_ADM["ClientView (reutilizado)\nPropuesta comercial"]
    TALLER_ADM["TallerView (reutilizado)\nOrden de producción"]
    COSTS["CostsView + Catálogo SQLite\nmateriales & márgenes"]
  end

  LAND -->|"CTA Consultar Comanda"| LOOK
  LAND -->|"CTA Acceso Equipo"| LOGIN
  LOOK -->|"GET /api/public/comandas/:codigo\n(con especificacion_3d_json)"| CL_RO
  LOGIN -->|"Rol operativo"| INBOX
  LOGIN -->|"Rol administrador"| DASH
  INBOX -->|"atencion_cliente"| CREATE_SC
  INBOX -->|"Abrir orden 3D"| TALLER_OP
  DASH -->|"Cotizar nuevo proyecto"| COT
  COT -->|"Enviar a comanda (vinculada)"| DASH
  DASH -->|"Ver como cliente"| CL_ADM
  DASH -->|"Ver en taller"| TALLER_ADM
  DASH -->|"Gestionar costos"| COSTS
```

### 3.1 Landing page pública de captación (`LandingView`)
- **Objetivo:** Presentar a Agencia Pugblicidad como taller especializado de rotulación e impresión, generar confianza y dirigir al cliente a **Consultar Comanda** o solicitar presupuesto por WhatsApp, y al equipo a **Acceso Equipo**.
- **Estructura vertical (100 % CSS Grid/Flex con tarjetas `#1a1a1a` y acentos `#ff6b00`, sin imágenes pesadas externas):**
  1. **Hero compacto:** Propuesta de valor clara, badge `.pill` (`TALLER VISUAL & 3D`), CTAs primarios (`Consultar mi comanda` en `.btn-primary` y `Solicitar cotización` por WhatsApp o enlace de contacto en `.btn-green` / `.btn-ghost`), más acceso discreto al equipo (`Acceso Equipo`).
  2. **Catálogo de servicios (10 tarjetas en grid responsive):**
     - **Fachadas ACM** (Alucobond + estructura + 3D)
     - **Corpóreos 3D** (Letras y logos en acrílico, ACM o acero)
     - **Cajas de luz** (Lightboxes retroiluminados LED)
     - **Neón Flex** (Tubos LED siliconados 12V)
     - **Banners** (Impresión de gran formato interior/exterior)
     - **Stickers** (Vinilo adhesivo, troquelado y etiquetas)
     - **Pendones** (Roll-up, arañas y soportes publicitarios)
     - **DTF** (Transferencia textil de alta definición)
     - **Plotter** (Corte de vinilo decorativo, vehicular y señalética)
     - **Armado e Instalación** (Ensamblaje eléctrico, bastidores y montaje en obra)
  3. **Proceso en 4 pasos:** `01. Asesoría y diseño` → `02. Visualización 3D y aprobación` → `03. Producción en taller` → `04. Armado e instalación`. Cada paso con número en `.accent` y descripción breve de 1-2 líneas.
  4. **Cierre / CTA final:** Recordatorio del código de seguimiento (`CMD-YYYY-NNNN`) y botón directo hacia `ClientLookupView`.
- **Nota de privacidad:** La landing NO muestra precios internos, formularios de costos, listado de clientes ni enlace al cotizador interno.

### 3.2 Consulta restringida de cliente por código (`ClientLookupView` + `ClientView`)
- **Entrada:** Campo único de texto con formato guiado (`Ej. CMD-2026-0001`), botón `Consultar estado` y soporte de `Enter`. Normaliza espacios y mayúsculas automáticamente.
- **Restricciones estrictas:**
  - **Nunca** muestra listado de otras comandas, buscador parcial, sugerencias ni contadores globales de órdenes.
  - **Nunca** muestra `costo_directo_usd`, `margen_pct`, `precio_venta_usd` (salvo política explícita), `notas_internas`, nombres de trabajadores, `auditoria_comandas` ni adjuntos con `visible_cliente = 0`.
  - Si la API no encuentra el código o hay un error, responde un mensaje genérico (`No encontramos una comanda activa con ese código. Verifica los caracteres e inténtalo de nuevo.`) para no facilitar enumeración.
- **Respuesta válida (solo campos públicos):**
  - Encabezado con `codigo`, `titulo`, `tipo_trabajo`, `estado` (badge semántico) y `fecha_entrega_estimada`.
  - Barra de progreso general (`progreso_pct` %) y línea de tiempo/pasos únicamente de `comanda_items` donde `visible_cliente = 1` (solo título, orden y estado: `Pendiente` / `En proceso` / `Completado`).
  - `resumen_publico` y enlaces a `adjuntos` con `visible_cliente = 1` (ej. arte aprobado o foto de entrega).
- **Integración 3D con `ClientView` (sin reescribir):**
  - Si `especificacion_3d_json` existe y es válido, se muestra un botón `Ver vista previa 3D` (o tarjeta integrada que activa `#tab-cliente` en modo `readonlyCliente`).
  - En modo consulta pública:
    - `AppStore` establece `showClientPrice = false` por defecto.
    - Se oculta `#btn-client-price` y el bloque `#client-price-box` permanece oculto (sin opción de revelarlo desde la vista pública).
    - No se renderizan controles internos, botones de edición ni pestañas de admin.
    - El cliente sí puede rotar el modelo, activar día/noche y cambiar el fondo de pared (`Concreto`, `Oscuro`, `Madera`) para validar visualmente su proyecto.
    - Se añade un botón flotante discreto `← Volver a mi comanda` para regresar al detalle textual en `ClientLookupView`.

### 3.3 Login de trabajadores y administrador (`LoginView`)
- **Diseño:** Tarjeta centrada `.card.card-accent` (`max-width: 420px`) sobre `--bg`, con logo de la marca, título `Acceso Equipo`, campos `Usuario o correo` y `Contraseña` (con toggle mostrar/ocultar), botón `.btn-primary` `Iniciar sesión` y enlace secundario `← Volver al inicio`.
- **Validación real en DB:**
  - Envía credenciales a la API de autenticación contra `trabajadores` (verificación de `password_hash` y `activo = 1`) y crea una sesión real en `sesiones`.
  - Nunca almacena contraseñas en `localStorage` ni incluye credenciales hardcodeadas en el bundle cliente.
  - Muestra errores claros en banner interno (`.alert-danger`): credenciales inválidas, usuario inactivo, demasiados intentos o API no disponible.
  - Al autenticar con éxito: redirige según `rol.es_admin` (`1` → `Tablero & Comandas`, `0` → `Mi Bandeja ([Rol])`).
- **Cierre de sesión:** `Cerrar sesión` revoca el token en `sesiones`, limpia el estado de usuario/comandas en memoria de `AppStore` y regresa a `inicio`.

### 3.4 Bandeja operativa de taller por rol (`OperationsPanelView` — modo operativo)
- **Cabecera compacta:** Saludo con nombre del trabajador, chip de rol (`[Rol]`), indicadores rápidos de su carga (`Pendientes`, `En progreso`, `Completadas hoy`) y botón `Actualizar`.
- **Filtro y vista de cola:** Lista de `comanda_items` asignados al rol del usuario (o asignados directamente a `trabajador_asignado_id`), filtrables por estado (`Todas` · `Pendiente` · `En progreso` · `Completado`) y prioridad (`urgente`, `alta`, `normal`, `baja`).
- **Acciones por ítem:**
  - Cambiar estado (`Pendiente` → `En progreso` → `Completado`) con confirmación inmediata y feedback por `ToastView`. El backend recalcula `progreso_pct` y registra la entrada en `auditoria_comandas`.
  - Ver `descripcion`, `titulo` de la comanda, `codigo`, `fecha_entrega_estimada`, `adjuntos` operativos del trabajo y `notas_internas` técnicas (sin costos).
  - Si la comanda incluye `especificacion_3d_json`, botón `Abrir en Modo Taller 3D`: carga la especificación en `AppStore` (sin alterar el borrador local del admin), abre `TallerView` reutilizando sus tarjetas de corte, panel eléctrico (en modo operativo sin mostrar precios unitarios/gasto USD si `puede_ver_costos = 0`) y checklist.
  - *Nota visual sobre `TallerView` para roles sin costo:* `TallerView` muestra `#tv-elec-total` (`Gasto eléctrico total`). Cuando la sesión tiene `puede_ver_costos = 0`, el contenedor padre `#tab-taller` recibe una clase CSS `is-no-costs` que oculta `.elec-total` y cualquier dato monetario sin modificar ni reescribir el archivo `TallerView.ts`.
- **Permiso especial para `Atención al cliente` (`puede_crear_comandas = 1`):**
  - Muestra el botón `+ Nueva Comanda` que despliega un formulario/drawer en `OperationsPanelView`: cliente (existente o nuevo: nombre, empresa, teléfono, email), proyecto, título, `tipo_trabajo` (los 10 tipos del esquema), `prioridad`, `fecha_entrega_estimada`, `resumen_publico`, `notas_internas`, adjuntos (enlace Drive/Dropbox/externo + flag `visible_cliente`) e ítems iniciales asignados por rol.
  - **Sin campos financieros:** No muestra ni permite editar `costo_directo_usd`, `margen_pct`, `precio_venta_usd` ni costos de `materiales`.

### 3.5 Tablero Administrador (`OperationsPanelView` — modo admin + vistas existentes)
Organizado en subpestañas internas (`.seg` / botones `.btn-mini`) dentro de `OperationsPanelView` para mantener limpia la navbar principal:

1. **Resumen & Avance (KPIs + barras de progreso):**
   - Tarjetas KPI en `.stats`: comandas activas, en producción, listas/entregadas, urgentes, avance promedio global (`%`).
   - **Avance por proyecto / comanda:** tabla/tarjetas con barra horizontal de `progreso_pct` (mismo gradiente `--accent → #10b981` de `#tv-bar`), prioridad, estado, fecha estimada y accesos rápidos (`Ver en Taller`, `Vista Cliente`, `Editar en Cotizador`).
   - **Avance por trabajador:** carga asignada, ítems completados vs totales y `%` de cumplimiento por `trabajador`.
   - **Avance por rol:** desglose de los 8 roles operativos (+ 9.ª plaza según confirmación) para detectar cuellos de botella en producción.
2. **Comandas & Creador vinculado desde `CotizadorView`:**
   - Listado filtrable por estado, prioridad, tipo de trabajo y búsqueda por código/cliente.
   - Botón `+ Crear Comanda` completo (incluye campos financieros: `costo_directo_usd`, `margen_pct`, `precio_venta_usd`, asignación de `comanda_materiales` con snapshot de costo).
   - **Vinculación desde `CotizadorView`:** En la pestaña `cotizador` (solo visible para Admin), se agrega una tarjeta/acción ligera contextual (sin reescribir `CotizadorView`) que permite enviar el `SignSpec` y `Quote` actuales directamente al creador de comandas de `OperationsPanelView`, precargando `especificacion_3d_json`, `tipo_trabajo`, `titulo`, `costo_directo_usd`, `margen_pct`, `precio_venta_usd` y `clientName`.
3. **Catálogo SQLite de `materiales` (junto a `CostsView`):**
   - En `#tab-costos` (`Costos & Materiales`), se mantiene íntegro `#costs-form` de `CostsView` (configuración local del motor de cotización 3D) y se anexa **debajo o en subvista alternable** (`Parámetros del Cotizador 3D` | `Catálogo de Materiales (DB)`) la tabla editable del catálogo SQLite `materiales` (`codigo`, `nombre`, `categoria`, `unidad`, `costo_unitario_usd`, `activo`) con alta, edición rápida, filtro por categoría y desactivación lógica.
   - Diferencia visual clara: badge `Local (navegador)` en `CostsView` vs badge `Base de datos SQLite` en el catálogo `materiales`.
4. **Auditoría de cambios (`auditoria_comandas`):**
   - Subvista cronológica filtrable por comanda, rol actor, trabajador y acción.
   - Muestra fecha/hora legible, código de comanda, actor + rol, `estado_anterior → estado_nuevo` y `detalle`. Solo lectura para garantizar trazabilidad.

---

## 4. Matriz de visibilidad estricta de datos

| Dato / Recurso | Público / Cliente (por código) | Roles operativos *(7 roles taller)* | Atención al cliente *(`atencion_cliente`)* | Administrador *(`administrador`)* |
| :--- | :---: | :---: | :---: | :---: |
| Landing, servicios y proceso (4 pasos) | Ver | Ver | Ver | Ver |
| Listado de comandas / proyectos | **Oculto** (solo 1 código exacto) | Solo ítems/comandas asignados a su rol | Comandas activas / creadas | Ver y filtrar todo |
| `comanda.codigo`, `titulo`, `tipo_trabajo`, `estado`, `progreso_pct`, `fecha_entrega_estimada` | Ver (su código) | Ver (asignadas) | Ver y crear | Ver, crear y editar |
| `comanda.resumen_publico` | Ver (su código) | Ver (asignadas) | Ver y editar | Ver, crear y editar |
| `comanda.especificacion_3d_json` en visor 3D | Ver en `ClientView` *(sin precio ni controles internos)* | Ver en `TallerView` *(sin total USD)* | Ver en `ClientView` / `TallerView` *(sin costos)* | Ver y editar en `CotizadorView` |
| `comanda_items` con `visible_cliente = 1` (título, orden, estado) | Ver (su código) | Ver y cambiar estado (su rol) | Ver y crear ítems | Ver, asignar y editar todo |
| `comanda_items` con `visible_cliente = 0` | **Oculto** | Ver y cambiar estado (su rol) | Ver y crear ítems | Ver, asignar y editar todo |
| `adjuntos` con `visible_cliente = 1` | Ver enlace (su código) | Ver enlace (asignadas) | Ver y agregar | Ver, agregar y eliminar |
| `adjuntos` con `visible_cliente = 0` | **Oculto** | Ver enlace (asignadas) | Ver y agregar | Ver, agregar y eliminar |
| `comanda.notas_internas` | **Oculto** | Ver (solo notas de sus órdenes) | Ver y editar | Ver y editar |
| Datos de contacto de `clientes` (teléfono, email, empresa) | **Oculto** | **Oculto** *(solo ref. visual del proyecto)* | Ver y registrar | Ver y editar |
| `clientes.notas_internas` | **Oculto** | **Oculto** | Ver y editar | Ver y editar |
| `costo_directo_usd`, `margen_pct` | **Oculto** | **Oculto** | **Oculto** | Ver y editar |
| `precio_venta_usd` / precio final en `ClientView` | **Oculto por defecto** *(no revelable en consulta)* | **Oculto** | **Oculto** | Ver, alternar y editar |
| `comanda_materiales` (`costo_unitario_snapshot_usd`, `subtotal_snapshot_usd`) | **Oculto** | **Oculto** *(solo cantidades/material si aplica)* | **Oculto** | Ver y editar |
| Catálogo `materiales` (`costo_unitario_usd`) y `CostsView` | **Oculto** | **Oculto** | **Oculto** | Ver y editar |
| `trabajadores` (usuarios, emails, estado activo, rol) | **Oculto** | **Oculto** *(solo su propia sesión)* | **Oculto** *(solo su propia sesión)* | Ver y gestionar |
| Métricas `%` por trabajador / por rol | **Oculto** | Solo su propio resumen en bandeja | Solo su propio resumen | Ver tablero completo |
| `auditoria_comandas` | **Oculto** | **Oculto** | **Oculto** | Ver (solo lectura) |
| Crear comanda | **No** | **No** | **Sí (sin costos)** | **Sí (completa)** |
| Crear/editar cotización en `CotizadorView` | **No** | **No** | **No** | **Sí** |

> **Principio de mínimo privilegio:** La API debe omitir (no solo ocultar con CSS) todas las columnas marcadas como **Oculto** en los JSON enviados al navegador según el rol del token en `sesiones`.

---

## 5. Inventario de nuevos componentes de presentación y estrategia de integración

### 5.1 Nuevos componentes en `src/presentation/views/`

| Componente | Responsabilidad única | Contenedor HTML propuesto | Dependencias / Puertos |
| :--- | :--- | :--- | :--- |
| `LandingView.ts` | Renderiza la página pública de captación (hero, 10 servicios, proceso en 4 pasos, CTAs a consulta/WhatsApp/acceso). | `<section id="tab-inicio" class="tab-panel">` | Solo `AppState` (lectura de `config.companyName` y estado API para avisos). |
| `ClientLookupView.ts` | Formulario de consulta por código exacto, tarjeta de resultado público, progreso, lista de etapas visibles, adjuntos públicos y botón para abrir `ClientView` 3D read-only. | `<section id="tab-consulta" class="tab-panel hidden">` | `AppStore` + cliente HTTP de consulta pública (`/api/public/comandas/:codigo`). |
| `LoginView.ts` | Formulario de autenticación para trabajadores/admin, manejo de errores (`401`, inactivo, sin red), estado de carga y redirección por rol. | `<section id="tab-login" class="tab-panel hidden">` | `AppStore` + cliente HTTP auth (`/api/auth/login`). |
| `OperationsPanelView.ts` | Vista unificada con dos modos estrictos según sesión: **Bandeja operativa** (ítems del rol, cambio de estado, apertura en `TallerView`, creador sin costos para `atencion_cliente`) y **Tablero Admin** (KPIs `%` por comanda/trabajador/rol, gestión de comandas, creador completo vinculado a `CotizadorView`, auditoría y tabla de `materiales` en `#tab-costos`). | `<section id="tab-operaciones" class="tab-panel hidden">` + slot anexo `<div id="admin-materials-panel">` dentro de `#tab-costos` | `AppStore` + cliente HTTP de operaciones/admin (`/api/comandas`, `/api/dashboard`, `/api/materiales`, `/api/auditoria`). |

### 5.2 Estrategia de integración sin romper ni reescribir vistas existentes

Todas las vistas actuales se conservan **intactas** con sus IDs DOM, atributos `data-action` y contratos de `render(state)`:

| Artefacto existente | Estrategia en Fase 2 | IDs / Contratos que permanecen intactos |
| :--- | :--- | :--- |
| `CotizadorView.ts` | **Sin reescribir.** Se mantiene `#tab-cotizador`. Opcionalmente en `main.ts` / `index.html` se añade un botón/bloque externo en `.col-summary` con `data-action="create-comanda-from-quote"` (visible solo para Admin) que lee `store.getState()` y abre el creador en `OperationsPanelView`. | `#job-type-grid`, `#svg-dropzone`, `#slot-cotizador`, `#price-suggested`, `#breakdown`, `#elec-card`, `#cart-list`, `#client-name`, todos los `data-bind`. |
| `ClientView.ts` | **Sin reescribir.** Se reutiliza para Admin y para consulta pública por código. En modo consulta pública (`state.readonlyCliente === true`), `AppStore` fuerza `showClientPrice = false` y un contenedor/clase `#tab-cliente.is-public-readonly` oculta `#btn-client-price` y `#client-price-box`, mostrando una barra flotante de retorno `← Volver a mi comanda`. | `#tab-cliente`, `#slot-cliente`, `#client-brand`, `#client-project`, `#client-specs`, `#client-price-box`, `#client-price`, `#btn-client-price`, botones `[data-action="wall"]`. |
| `TallerView.ts` | **Sin reescribir.** Se reutiliza para Taller Operativo y Admin. Cuando el usuario tiene `puede_ver_costos === 0`, la clase `#tab-taller.is-no-costs` oculta `.elec-total` (`#tv-elec-total`) mediante CSS y añade una barra superior `← Volver a Mi Bandeja`. | `#tab-taller`, `#slot-taller`, `#tv-title`, `#tv-dims`, `#tv-specs`, `#tv-elec`, `#tv-elec-total`, `#tv-pct`, `#tv-bar`, `#tv-checklist`. |
| `CostsView.ts` | **Sin reescribir.** Permanece `#costs-form` con guardado automático local. Se agrega debajo un panel hermano `<div id="admin-materials-panel">` (con selector `Parámetros Cotizador 3D` / `Catálogo Materiales SQLite`) gestionado por `OperationsPanelView`. | `#tab-costos`, `#costs-brand`, `#save-badge`, `#btn-reset-config`, `#costs-form`. |
| `PrintView.ts` | **Sin cambios.** Solo invocable por Admin desde `#tab-cotizador`. | `#print-sheet`. |
| `ViewportController.ts` | **Sin reescribir** (solo asegurar que `mountForTab` ignore los nuevos `TabId`: `inicio`, `consulta`, `login`, `operaciones` igual que hoy ignora `costos`, y extender el tipo `MODE_LABELS` / `TabId` de forma compatible). | `#viewport-shell`, `#viewport-host`, `#viewport-mode-tag`, `#btn-montada`, `#btn-explodida`, `#btn-rotate`, `#btn-cotas`, `#btn-env`, `#exploded-legend`. |
| `ToastView.ts` | **Sin cambios.** Reutilizado para confirmaciones de login, cambio de estado, creación de comandas y avisos de modo offline. | `#toasts`. |
| `ThreeSignRenderer` / `SignModelBuilder` | **Sin cambios.** | API pública del puerto `SignRenderer`. |
| `src/domain` y `server/src` | **No modificados** por el rol UX/UI. | Se respetan las pruebas en `tests/architecture.test.ts` (presentación no importa SQLite ni lógica de negocio; consume puertos/servicios API vía `AppStore` o adaptadores en `src/infrastructure`). |

### 5.3 Cambios mínimos previstos en `AppStore.ts`, `index.html` y `main.ts`
- **`AppStore.ts`:** Extender `TabId` a `'inicio' | 'consulta' | 'login' | 'operaciones' | 'cotizador' | 'cliente' | 'taller' | 'costos'`, añadir sub-estado ligero de presentación (`auth`, `apiStatus: 'unknown' | 'online' | 'offline'`, `readonlyCliente`, `publicComanda`, `tallerReturnTab`, `pendingQuoteForComanda`). Mantener `subscribe`, `notify` y todos los métodos actuales intactos.
- **`index.html`:** Actualizar `<nav class="tabs">` para soportar renderizado dinámico por rol (conservando los 4 botones existentes con sus IDs), agregar `<section>` para `inicio`, `consulta`, `login`, `operaciones`, y el contenedor `#admin-materials-panel` dentro de `#tab-costos`, más los botones contextuales externos (`#btn-create-comanda-from-quote` en `#tab-cotizador`, `#client-back-bar` en `#tab-cliente`, `#taller-back-bar` en `#tab-taller`).
- **`main.ts`:** Instanciar las 4 nuevas vistas, registrar los nuevos casos de `data-action` en el listener delegado (`lookup-comanda`, `open-public-3d`, `back-to-consulta`, `back-to-bandeja`, `logout`, `create-comanda-from-quote`, `set-item-status`, `open-taller-comanda`, `ops-subtab`, `costs-subtab`) y comprobar disponibilidad de la API al iniciar (sin bloquear el render inicial).

---

## 6. Manejo de estados vacíos, errores y modo degradado

| Escenario | Comportamiento UX/UI | Tono / Estilo visual |
| :--- | :--- | :--- |
| **API local no disponible / despliegue estático (GitHub Pages)** | La aplicación **no se rompe ni muestra pantalla en blanco**. `LandingView` funciona al 100 %. En `ClientLookupView` y `LoginView` se muestra un banner discreto `.status-banner.is-warn` explicando: *«Modo demostración / estático: el servidor de datos no está conectado en este entorno. Para consultar comandas en vivo o iniciar sesión, ejecuta la API local o usa el enlace de atención directa.»* Se deshabilita el submit engañoso o se ofrece reintentar conexión (`Reintentar`). | Borde `rgba(252, 211, 77, 0.45)`, fondo `rgba(252, 211, 77, 0.08)`, texto `--warn`. Sin alertas modales invasivas. |
| **Estado de carga (fetch en curso)** | Botones principales muestran texto temporal (`Buscando…`, `Ingresando…`, `Guardando…`) y `disabled`. Tablas/bandejas muestran skeletons sutiles en `--panel` sin saltos bruscos de layout. | Consistente con `--card` / `--panel`, opacidad reducida. |
| **Consulta de comanda: campo vacío o formato inválido** | Validación ligera en cliente antes del request (ej. código no vacío y caracteres válidos). Borde del input en `--danger` y ayuda bajo el campo. | Sin exponer reglas internas de base de datos. |
| **Consulta de comanda: código no encontrado (`404`)** | Tarjeta `.empty-state` con icono/etiqueta neutra y mensaje genérico: *«No encontramos una comanda con ese código. Revisa el formato (ej. CMD-2026-0001) o contáctanos por WhatsApp.»* Nunca lista códigos similares. | Borde dashed `--border`, texto `--muted` / `--text-soft`. |
| **Login fallido (`401`) o cuenta desactivada (`403`)** | Mensaje inline claro dentro de `LoginView` (`Usuario o contraseña incorrectos` / `Cuenta desactivada por administración`), limpia solo el campo de contraseña y mantiene el usuario. | Banner `.alert-danger` con acento `--danger`. |
| **Sesión expirada durante operación (`401`)** | Revoca el estado local de sesión, conserva cualquier borrador de `CotizadorView` en `localStorage`, muestra toast de error (`Tu sesión expiró. Vuelve a iniciar sesión.`) y redirige a `login`. | `ToastView` (`error`). |
| **Bandeja de taller vacía** | Mensaje motivador/claro: *«No tienes ítems pendientes asignados a [Rol] en este momento.»* con botón `Actualizar` para refrescar la cola. | `.empty-state` con borde dashed `--border`. |
| **Sin resultados por filtro en Tablero Admin** | Muestra contador `0 resultados` y botón `Limpiar filtros`. | Inline en el cuerpo de la tabla. |
| **Comanda sin `especificacion_3d_json`** | En `ClientLookupView`: simplemente no se muestra el botón de vista 3D (o muestra nota sutil *«Este tipo de orden no incluye vista previa 3D interactiva»* para impresos planos como banner/sticker/DTF). En Taller: la orden funciona normalmente con su checklist e info técnica sin forzar un modelo 3D equivocado. | Sin errores en consola ni visores rotos. |
| **Error al parsear `especificacion_3d_json`** | Fallback seguro: oculta el visor 3D para esa orden y notifica de forma no intrusiva (`No se pudo cargar la vista previa 3D de esta orden.`). | Mantiene legible el resto de la comanda. |
| **Fallo de red al actualizar estado de un ítem** | No deja el estado optimista inconsistente; revierte el selector/botón al estado confirmado y lanza `ToastView` (`error`) con opción de reintentar. | Consistencia con la base de datos real. |
| **Catálogo SQLite `materiales` no disponible en `CostsView`** | Solo la subvista `Catálogo de Materiales (DB)` muestra el aviso de reconexión; la pestaña `Parámetros del Cotizador 3D` (`CostsView`) sigue operando al 100 % con `localStorage`. | Degradación parcial elegante. |

---

## 7. Checklist de validación UX/UI para Fase 2

- [ ] Contraste legible de texto `--text` / `--text-soft` / `--muted` sobre `--bg` (`#111111`) y `--card` (`#1a1a1a`).
- [ ] Navbar nunca desborda en móvil (`<= 860px`): scroll horizontal suave en `.tabs` o compactación limpia de padding.
- [ ] Cero dependencias de CDN externas (sin Google Fonts, sin Tailwind CDN, sin librerías de iconos remotas).
- [ ] Cero fugas de costos, márgenes, notas internas o listado de comandas en vistas Públicas / Cliente / Taller operativo.
- [ ] Flujo `Landing → Consultar Comanda → ClientView 3D (sin precio)` probado con comanda con y sin `especificacion_3d_json`.
- [ ] Flujo `CotizadorView → Crear comanda → Tablero Admin → Mi Bandeja [Rol] → TallerView` verificado sin perder ningún ID existente.
- [ ] Comportamiento degradado limpio comprobado cuando la API está apagada (build estático de Vite / GitHub Pages).
- [ ] `pnpm typecheck`, `pnpm test` (incluyendo `tests/architecture.test.ts`) y `pnpm build` en verde.
