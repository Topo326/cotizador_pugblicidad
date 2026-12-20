# Base de Datos — Agencia Pugblicidad (`cotizador_pugblicidad`)

Esquema relacional **oficial de 12 tablas** implementado en **SQLite** (modo WAL + `PRAGMA foreign_keys = ON`) con IDs enteros `INTEGER PRIMARY KEY AUTOINCREMENT`, preparado 1:1 para futura migración a **PostgreSQL / Supabase** (`SERIAL` / `GENERATED ALWAYS AS IDENTITY`).

- Esquema DDL: [`server/src/db/schema.sql`](../server/src/db/schema.sql)
- Adaptador: [`server/src/db/database.ts`](../server/src/db/database.ts)
- Hashing de contraseñas: [`server/src/db/password.ts`](../server/src/db/password.ts) (`node:crypto` `scryptSync` + salt aleatorio 16B + `timingSafeEqual`)
- Semilla idempotente: [`server/src/db/seed.ts`](../server/src/db/seed.ts)

---

## 1. Diagrama Entidad-Relación (ERD Oficial — 12 tablas)

```mermaid
erDiagram
    roles ||--o{ empleados : "asigna"
    roles ||--o{ comanda_etapas : "responsable de"
    empleados ||--o{ sesiones_empleados : "inicia"
    empleados ||--o{ comanda_checklist : "completa"
    empleados ||--o{ adjuntos : "sube"

    clientes ||--o{ proyectos : "contrata"
    clientes ||--o{ comandas : "titular de"
    proyectos ||--o{ comandas : "agrupa"

    comandas ||--o{ comanda_items : "detalla"
    comandas ||--o{ comanda_etapas : "avanza por"
    comandas ||--o{ comanda_materiales : "consume"
    comandas ||--o{ adjuntos : "adjunta"

    comanda_etapas ||--o{ comanda_checklist : "verifica"
    materiales ||--o{ comanda_materiales : "referenciado en"

    roles {
        INTEGER id PK
        TEXT codigo UK
        TEXT nombre UK
        TEXT descripcion
        INTEGER es_admin
        INTEGER puede_crear_comandas
        INTEGER puede_ver_costos
    }

    empleados {
        INTEGER id PK
        INTEGER rol_id FK
        TEXT nombre
        TEXT usuario UK
        TEXT password_hash
        INTEGER activo
        TEXT created_at
    }

    sesiones_empleados {
        INTEGER id PK
        INTEGER empleado_id FK
        TEXT token_hash UK
        TEXT login_at
        TEXT logout_at
        TEXT expires_at
    }

    clientes {
        INTEGER id PK
        TEXT nombre
        TEXT documento
        TEXT telefono
        TEXT email
        TEXT created_at
    }

    proyectos {
        INTEGER id PK
        INTEGER cliente_id FK
        TEXT nombre
        TEXT descripcion
        TEXT created_at
    }

    comandas {
        INTEGER id PK
        TEXT codigo_comanda UK
        INTEGER proyecto_id FK
        INTEGER cliente_id FK
        TEXT estado_general
        TEXT notas_internas
        TEXT especificacion_3d_json
        REAL margen_pct
        REAL precio_venta_usd
        TEXT created_at
        TEXT updated_at
    }

    comanda_items {
        INTEGER id PK
        INTEGER comanda_id FK
        TEXT producto
        TEXT medida
        INTEGER cantidad
        TEXT especificaciones
    }

    comanda_etapas {
        INTEGER id PK
        INTEGER comanda_id FK
        INTEGER rol_id FK
        TEXT nombre_etapa
        INTEGER orden
        TEXT estado
        TEXT iniciada_at
        TEXT completada_at
    }

    comanda_checklist {
        INTEGER id PK
        INTEGER etapa_id FK
        TEXT descripcion
        INTEGER completado
        INTEGER completado_por FK
        TEXT completado_at
    }

    materiales {
        INTEGER id PK
        TEXT nombre UK
        TEXT unidad
        REAL costo_unitario_actual
        INTEGER activo
    }

    comanda_materiales {
        INTEGER id PK
        INTEGER comanda_id FK
        INTEGER material_id FK
        REAL cantidad
        REAL costo_unitario_snapshot
    }

    adjuntos {
        INTEGER id PK
        INTEGER comanda_id FK
        TEXT nombre_archivo
        TEXT url_externa
        TEXT tipo
        INTEGER subido_por FK
        TEXT created_at
    }
```

### Columnas adicionales mínimas justificadas
Para soportar autenticación segura, RBAC, cotizador 3D y control de márgenes sin romper la estructura de 12 tablas del ERD:
- **`roles`**: `codigo` (identificador estable para código/permisos), `es_admin`, `puede_crear_comandas`, `puede_ver_costos`.
- **`sesiones_empleados`**: `token_hash` (nunca se almacena el token en plano) y `expires_at` (vencimiento obligatorio).
- **`comandas`**: `especificacion_3d_json` (`SignSpec` serializado para letreros 3D), `margen_pct` y `precio_venta_usd` (cálculo comercial congelado al emitir la comanda).

---

## 2. Diccionario de Tablas, Constraints e Índices

| # | Tabla | Descripción | PK / UNIQUE | FKs y DELETE | CHECKs relevantes |
|---|---|---|---|---|---|
| 1 | `roles` | 10 roles (1 Admin + 9 operativos, incluyendo `Corte Láser`) | `id` PK, `codigo` UK, `nombre` UK | — | `es_admin`, `puede_crear_comandas`, `puede_ver_costos` en `(0,1)` |
| 2 | `empleados` | Personal interno del taller | `id` PK, `usuario` UK | `rol_id -> roles(id)` | `activo IN (0,1)` |
| 3 | `sesiones_empleados` | Sesiones activas (`logout_at IS NULL`) e historial | `id` PK, `token_hash` UK | `empleado_id -> empleados(id) ON DELETE CASCADE` | — |
| 4 | `clientes` | Datos de contacto y documento del cliente | `id` PK | — | — |
| 5 | `proyectos` | Agrupación de comandas por cliente | `id` PK | `cliente_id -> clientes(id)` | — |
| 6 | `comandas` | Orden de trabajo principal y código público | `id` PK, `codigo_comanda` UK | `proyecto_id -> proyectos(id)`, `cliente_id -> clientes(id)` | `estado_general IN ('pendiente','en_proceso','completada','entregada')`, `margen_pct >= 0`, `precio_venta_usd >= 0` |
| 7 | `comanda_items` | Productos/renglones solicitados en la comanda | `id` PK | `comanda_id -> comandas(id) ON DELETE CASCADE` | `cantidad > 0` |
| 8 | `comanda_etapas` | Etapas secuenciales por rol dentro de la comanda | `id` PK | `comanda_id -> comandas(id) ON DELETE CASCADE`, `rol_id -> roles(id)` | `estado IN ('pendiente','en_proceso','completada')` |
| 9 | `comanda_checklist` | Subtareas verificables de cada etapa | `id` PK | `etapa_id -> comanda_etapas(id) ON DELETE CASCADE`, `completado_por -> empleados(id)` | `completado IN (0,1)` |
| 10 | `materiales` | Catálogo maestro de insumos y costo actual | `id` PK, `nombre` UK | — | `costo_unitario_actual >= 0`, `activo IN (0,1)` |
| 11 | `comanda_materiales` | Consumo de insumos con costo congelado (snapshot) | `id` PK | `comanda_id -> comandas(id) ON DELETE CASCADE`, `material_id -> materiales(id)` | `cantidad > 0`, `costo_unitario_snapshot >= 0` |
| 12 | `adjuntos` | Enlaces externos (Google Drive, etc.) por comanda | `id` PK | `comanda_id -> comandas(id) ON DELETE CASCADE`, `subido_por -> empleados(id)` | `tipo IN ('diseno','referencia','comprobante')` |

### Índices explícitos (19)
- `empleados`: `idx_empleados_rol_id (rol_id)`, `idx_empleados_usuario (usuario)`
- `sesiones_empleados`: `idx_sesiones_empleados_token_hash (token_hash)`, `idx_sesiones_empleados_empleado_id (empleado_id)`
- `proyectos`: `idx_proyectos_cliente_id (cliente_id)`
- `comandas`: `idx_comandas_codigo_comanda (codigo_comanda)`, `idx_comandas_proyecto_id (proyecto_id)`, `idx_comandas_cliente_id (cliente_id)`, `idx_comandas_estado_general (estado_general)`
- `comanda_items`: `idx_comanda_items_comanda_id (comanda_id)`
- `comanda_etapas`: `idx_comanda_etapas_comanda_orden (comanda_id, orden)`, `idx_comanda_etapas_rol_id (rol_id)`, `idx_comanda_etapas_estado (estado)`
- `comanda_checklist`: `idx_comanda_checklist_etapa_id (etapa_id)`, `idx_comanda_checklist_completado_por (completado_por)`
- `comanda_materiales`: `idx_comanda_materiales_comanda_id (comanda_id)`, `idx_comanda_materiales_material_id (material_id)`
- `adjuntos`: `idx_adjuntos_comanda_id (comanda_id)`, `idx_adjuntos_subido_por (subido_por)`

---

## 3. Roles Oficiales (1 Admin + 9 Operativos)

La 9.ª plaza operativa quedó resuelta oficialmente como **`Corte Láser`** (`corte_laser`).

| # | Código | Nombre | `es_admin` | `puede_crear_comandas` | `puede_ver_costos` | Usuario seed |
|---|---|---|---:|---:|---:|---|
| 1 | `administrador` | Admin | 1 | 1 | 1 | `admin` |
| 2 | `atencion_cliente` | Atención al cliente | 0 | 1 | 0 | `atencion` |
| 3 | `disenador` | Diseñador | 0 | 0 | 0 | `disenador` |
| 4 | `plotter` | Plotter | 0 | 0 | 0 | `plotter` |
| 5 | `corte_laser` | Corte Láser | 0 | 0 | 0 | `corte_laser` |
| 6 | `dtf` | DTF | 0 | 0 | 0 | `dtf` |
| 7 | `fabricador` | Fabricador | 0 | 0 | 0 | `fabricador` |
| 8 | `armador` | Armador | 0 | 0 | 0 | `armador` |
| 9 | `ayudante_auxiliar` | Ayudante auxiliar | 0 | 0 | 0 | `auxiliar` |
| 10 | `instalador` | Instalador | 0 | 0 | 0 | `instalador` |

> Contraseñas iniciales de desarrollo (almacenadas como `scrypt$<salt16B>$<hash64B>`): `admin` → `Admin123!`, resto de empleados → `Taller123!`.

---

## 4. Política de Snapshot de Costos (`comanda_materiales`)

Los precios del catálogo (`materiales.costo_unitario_actual`) fluctúan con el tiempo. Para garantizar trazabilidad financiera exacta de comandas históricas:

1. Al asociar un material a una comanda, se copia su costo vigente en `comanda_materiales.costo_unitario_snapshot`.
2. El subtotal histórico de cada línea se calcula como `cantidad * costo_unitario_snapshot`.
3. Cambiar `materiales.costo_unitario_actual` **nunca modifica** el costo ni el `precio_venta_usd` de comandas emitidas anteriormente.

---

## 5. Ejecución y Semilla Idempotente

```powershell
pnpm.cmd run db:seed
```

- Crea/actualiza `server/data/pugblicidad.sqlite` (ignorado por Git en `.gitignore`).
- Acepta la variable de entorno `DATABASE_PATH` (archivo personalizado o `:memory:`).
- Es 100% idempotente: primera corrida → `"seeded": true`; ejecuciones siguientes → `"seeded": false` sin duplicar registros.

Datos demo incluidos:
- **10 roles**, **10 empleados**, **14 materiales**, **2 clientes**, **2 proyectos**.
- **`CMD-2026-0001`** (`Yeidibeth Esperanza` — *Cuadros Decorativos en MDF*): 2 ítems, 4 etapas (`Diseño` completada, `Plotter` en proceso, `Corte láser` pendiente, `Armado` pendiente), 8 checks, 2 materiales (`MDF`×2 + `Vinilo`×1.5 = `$62.00` costo, `$89.90` venta con 45% margen), 3 adjuntos.
- **`CMD-2026-0002`** (`Café Central C.A.` — *Fachada ACM + Corpóreos 3D*): `especificacion_3d_json` válido (`SignSpec`), 1 ítem, 4 etapas (`Diseño` completada, `Fabricación` en proceso, `Armado` pendiente, `Instalación` pendiente), 8 checks, 6 materiales (`$864.70` costo, `$1,253.82` venta con 45% margen), 3 adjuntos.

---

## 6. Guía de Migración a PostgreSQL / Supabase

### 6.1 Mapeo de Tipos

| SQLite (actual) | PostgreSQL / Supabase | Notas |
|---|---|---|
| `INTEGER PRIMARY KEY AUTOINCREMENT` | `INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY` (o `SERIAL PRIMARY KEY`) | Secuencias automáticas nativas compatibles 1:1. |
| `TEXT` (ISO-8601 UTC) | `TIMESTAMPTZ NOT NULL DEFAULT now()` | Todas las fechas se persisten en UTC con sufijo `Z`. |
| `INTEGER CHECK (x IN (0, 1))` | `BOOLEAN NOT NULL DEFAULT false` | Mapear `0 → false`, `1 → true`. |
| `REAL CHECK (x >= 0)` | `NUMERIC(12,2) CHECK (x >= 0)` | Precisión exacta para montos USD y costos unitarios. |
| `TEXT` (`especificacion_3d_json`) | `JSONB` | Permite indexación GIN y validación estructural. |

### 6.2 Políticas RLS (Row Level Security) Recomendadas

Habilitar `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` en las 12 tablas:

- **`roles` y `materiales`**: `roles` lectura para empleados autenticados; `materiales` solo para `es_admin = true` o `puede_ver_costos = true`. Escritura exclusiva de `es_admin = true`.
- **`empleados` y `sesiones_empleados`**: en Supabase Auth se puede delegar el manejo de tokens a `auth.sessions`; `empleados` permite `SELECT` propio o total para `es_admin = true`, escritura solo `es_admin = true`.
- **`clientes`, `proyectos`, `comandas`, `comanda_items`**: lectura para personal autenticado (ocultando `margen_pct`, `precio_venta_usd` y `notas_internas` mediante vista/RPC cuando `puede_ver_costos = false`). Creación/edición para `es_admin = true` o `puede_crear_comandas = true`.
- **`comanda_etapas` y `comanda_checklist`**: lectura para todo empleado autenticado; `UPDATE` solo para `es_admin = true` o el rol asignado en `comanda_etapas.rol_id`.
- **`comanda_materiales`**: acceso restringido a `es_admin = true` o `puede_ver_costos = true`.
- **`adjuntos`**: lectura para empleados autenticados; `INSERT`/`DELETE` para `es_admin = true`, `atencion_cliente` o el `subido_por`.

### 6.3 Consulta Pública por Código de Comanda

No abrir `SELECT` directo al rol `anon`. Exponer una función RPC `SECURITY DEFINER` (p. ej. `obtener_seguimiento_comanda(p_codigo TEXT)`) que filtre estrictamente por `codigo_comanda` y retorne únicamente:
- `codigo_comanda`, `estado_general`, `updated_at`, `especificacion_3d_json` (si aplica)
- `comanda_items` (`producto`, `medida`, `cantidad`)
- `comanda_etapas` (`nombre_etapa`, `orden`, `estado`, `completada_at`) y progreso calculado a partir de `comanda_checklist`
- Nunca exponer `notas_internas`, `margen_pct`, `precio_venta_usd`, `comanda_materiales`, `adjuntos` de tipo `comprobante`, ni `documento`/`telefono`/`email` completos del cliente.
