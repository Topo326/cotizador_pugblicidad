# Agencia Pugblicidad — Plataforma 3D, Comandas y Taller (MVP)

Aplicación web integral para **Agencia Pugblicidad** que combina:
- **Landing page pública** de captación y servicios del taller gráfico y de montaje.
- **Seguimiento restringido de cliente por código** (`CMD-2026-0001` o `CMD-2026-0002`), con vista previa 3D aislada cuando aplica y sin exposición de costos, empleados ni datos internos.
- **Autenticación y control de acceso por rol (RBAC)** validado en base de datos SQLite en cada petición (ERD oficial de **12 tablas** con `INTEGER PRIMARY KEY AUTOINCREMENT` y **10 roles** incluyendo **Corte Láser**).
- **Bandeja operativa de taller**, **tablero de administración** (avance `%` por comanda/proyecto, rendimiento por empleado y por rol), gestión de **comandas** (`comanda_items`, `comanda_etapas`, `comanda_checklist`), **materiales con snapshot de costos (`costo_unitario_snapshot`)**, **adjuntos externos (Google Drive)** y **sesiones de empleados (`sesiones_empleados`)**.
- **Cotizador 3D WebGL** (Three.js): Fachadas ACM, Letras Corpóreas 3D, Cajas de Luz y Neón Flex.

Construida con **TypeScript + Vite + Fastify + SQLite (`better-sqlite3`)** respetando **Clean Architecture**. En despliegue estático (GitHub Pages) se activa automáticamente un **Modo Demo** sobre `localStorage` con los mismos datos semilla para validar todo el flujo sin necesidad de levantar servidor local.

## Arquitectura

```text
cotizador_pugblicidad/
├── docs/
│   ├── DATABASE.md              # ERD Mermaid, diccionario, snapshots y guía PostgreSQL/Supabase
│   └── UX_ARCHITECTURE.md       # Mapa de navegación, flujos por rol y matriz de visibilidad
├── scripts/
│   └── dev.mjs                  # Levanta Vite (:5173) y API Fastify (:3001) en paralelo
├── server/
│   ├── src/
│   │   ├── db/                  # schema.sql, database.ts, password.ts (scrypt), seed.ts
│   │   ├── middleware/          # auth.ts (RBAC vivo desde SQLite en cada petición)
│   │   ├── repositories/        # Auth, Catalog, Comanda, Metrics
│   │   ├── routes/              # auth, public, comandas, catalog, metrics
│   │   ├── app.ts               # Factory buildApp(db)
│   │   └── index.ts             # Servidor HTTP en :3001
│   └── tests/api.test.ts        # Pruebas de integración Fastify + SQLite en memoria
├── src/
│   ├── domain/                  # Entidades puras, catálogo y cálculos (0 imports externos)
│   │   ├── model/               # SignSpec, PricingConfig, Quote, operations, catalog, types
│   │   └── services/            # GeometryCalculator, ElectricalCalculator, QuoteCalculator
│   ├── application/             # Casos de uso, DTOs y puertos (interfaces)
│   │   ├── dto/                 # QuoteDocument, QuoteItem
│   │   ├── ports/               # Storage, SignRenderer, Auth/Operations/Catalog/Metrics/PublicTracking
│   │   └── use-cases/           # pricing, cart, draft, operations, BuildQuoteDocument, WhatsAppMessage
│   ├── infrastructure/          # Adaptadores concretos
│   │   ├── rendering/           # ThreeSignRenderer, SignModelBuilder, GraphicFactory, textures + fuente local
│   │   ├── http/                # ApiClient + HttpOperationsAdapters (/api)
│   │   ├── demo/                # DemoOperationsAdapters (localStorage para GitHub Pages)
│   │   ├── storage/             # Repositorios sobre Storage
│   │   └── browser/             # BrowserClipboard
│   ├── presentation/            # UI, estilos propios y stores reactivos
│   │   ├── state/               # AppStore (cotizador) + OperationsStore (auth/comandas/métricas)
│   │   ├── views/               # Landing, ClientLookup, Login, OperationsPanel + Cotizador, Client, Taller, Costs, Print, Viewport, Toast
│   │   └── styles.css           # CSS propio 100% offline
│   ├── shared/                  # Utilidades puras (USD, escapeHtml)
│   └── main.ts                  # Composition Root + sonda /api/health
└── tests/                       # Pruebas de dominio, casos de uso, render y límites Clean Architecture
```

Los límites de dependencias de Clean Architecture se verifican automáticamente en `tests/architecture.test.ts`.

## Comandos

```bash
# Instalar dependencias
pnpm install

# Inicializar y poblar SQLite (idempotente -> server/data/pugblicidad.sqlite)
pnpm run db:seed

# Desarrollo completo (frontend :5173 con proxy /api + backend Fastify :3001)
pnpm run dev:all

# Solo frontend (Vite) o solo backend (Fastify)
pnpm run dev
pnpm run dev:server

# Verificación de tipos (frontend + server)
pnpm run typecheck

# Pruebas unitarias, de arquitectura y de API
pnpm run test

# Compilación de producción estática (dist/ para GitHub Pages)
pnpm run build
```

## Cuentas semilla para validación MVP (10 roles)

| Usuario | Contraseña | Rol | Acceso principal |
|---|---|---|---|
| `admin` | `Admin123!` | Administrador | Acceso total: tablero de avance, cotizador 3D, costos/márgenes, materiales, empleados y sesiones |
| `atencion` | `Taller123!` | Atención al cliente | Bandeja + crear clientes (con documento), proyectos y comandas (sin costos ni márgenes) |
| `disenador` | `Taller123!` | Diseñador | Bandeja de etapas de diseño + checklist + Modo Taller 3D (sin costos) |
| `plotter` | `Taller123!` | Plotter | Bandeja de etapas de plotter + checklist + Modo Taller 3D (sin costos) |
| `corte_laser` | `Taller123!` | Corte Láser | Bandeja de corte/grabado MDF y acrílico + checklist + Modo Taller 3D (sin costos) |
| `dtf` | `Taller123!` | DTF | Bandeja de etapas DTF + checklist + Modo Taller 3D (sin costos) |
| `fabricador` | `Taller123!` | Fabricador | Bandeja de fabricación + checklist + Modo Taller 3D (sin costos) |
| `armador` | `Taller123!` | Armador | Bandeja de armado + checklist + Modo Taller 3D (sin costos) |
| `auxiliar` | `Taller123!` | Ayudante auxiliar | Bandeja auxiliar + checklist + Modo Taller 3D (sin costos) |
| `instalador` | `Taller123!` | Instalador | Bandeja de instalación + checklist + Modo Taller 3D (sin costos) |

**Comandas demo para la consulta pública de clientes:**
- `CMD-2026-0001` — **Yeidibeth Esperanza** (Cuadros MDF: productos, etapas con Corte Láser y checklist público).
- `CMD-2026-0002` — **Café Central C.A.** (Fachada 3D interactiva con visor WebGL aislado en solo lectura).

**Las 12 tablas del ERD oficial (`INTEGER PRIMARY KEY AUTOINCREMENT`):**
`roles`, `empleados`, `sesiones_empleados`, `clientes`, `proyectos`, `materiales`, `comandas`, `comanda_items`, `comanda_etapas`, `comanda_checklist`, `comanda_materiales` (con `costo_unitario_snapshot`) y `adjuntos` (`diseno`, `referencia`, `comprobante`).

## Documentación técnica

- [Esquema SQLite, ERD y migración a PostgreSQL/Supabase](docs/DATABASE.md)
- [Arquitectura UX/UI, flujos y matriz de visibilidad por rol](docs/UX_ARCHITECTURE.md)

## Despliegue en GitHub Pages

El workflow [`.github/workflows/static.yml`](.github/workflows/static.yml) ejecuta `pnpm install --frozen-lockfile`, `pnpm run test` y `pnpm run build` en cada push a `main` y publica `./dist`. Al no existir backend en GitHub Pages, el frontend detecta el timeout de `/api/health` y activa automáticamente el **Modo Demo** (`localStorage`).
