# Base de Datos — Agencia Pugblicidad (`cotizador_pugblicidad`)

Esquema relacional diseñado en **SQLite** (modo WAL + integridad referencial `PRAGMA foreign_keys = ON`) con SQL estándar preparado para una migración directa a **PostgreSQL / Supabase**.

- Esquema DDL: [`server/src/db/schema.sql`](../server/src/db/schema.sql)
- Adaptador: [`server/src/db/database.ts`](../server/src/db/database.ts)
- Hashing de contraseñas: [`server/src/db/password.ts`](../server/src/db/password.ts) (`node:crypto` `scryptSync` + salt 16 bytes + `timingSafeEqual`)
- Semilla idempotente: [`server/src/db/seed.ts`](../server/src/db/seed.ts)

---

## 1. Diagrama Entidad-Relación (ERD)

```mermaid
erDiagram
    roles ||--o{ trabajadores : "asigna rol"
    roles ||--o{ comanda_items : "responsable de etapa"
    trabajadores ||--o{ sesiones : "inicia"
    trabajadores ||--o{ proyectos : "crea"
    trabajadores ||--o{ comandas : "crea"
    trabajadores ||--o{ comanda_items : "asignado a"
    trabajadores ||--o{ comanda_items : "actualiza"
    trabajadores ||--o{ adjuntos : "sube"
    trabajadores ||--o{ auditoria_comandas : "ejecuta"

    clientes ||--o{ proyectos : "contrata"
    clientes ||--o{ comandas : "titular de"

    proyectos ||--o{ comandas : "agrupa"
    proyectos ||--o{ adjuntos : "documenta"

    comandas ||--o{ comanda_items : "tiene checklist"
    comandas ||--o{ comanda_materiales : "consume"
    comandas ||--o{ adjuntos : "referencia"
    comandas ||--o{ auditoria_comandas : "registra"

    comanda_items ||--o{ auditoria_comandas : "origen de evento"
    materiales ||--o{ comanda_materiales : "cotizado en"

    roles {
        TEXT id PK
        TEXT codigo UK
        TEXT nombre
        TEXT descripcion
        INTEGER es_admin
        INTEGER puede_crear_comandas
        INTEGER puede_ver_costos
        INTEGER orden_flujo
        TEXT creado_en
    }

    trabajadores {
        TEXT id PK
        TEXT nombre
        TEXT usuario UK
        TEXT email UK
        TEXT password_hash
        TEXT rol_id FK
        INTEGER activo
        TEXT creado_en
        TEXT actualizado_en
    }

    sesiones {
        TEXT id PK
        TEXT token_hash UK
        TEXT trabajador_id FK
        TEXT expira_en
        TEXT revocada_en
        TEXT creado_en
    }

    clientes {
        TEXT id PK
        TEXT nombre
        TEXT empresa
        TEXT telefono
        TEXT email
        TEXT notas_internas
        TEXT creado_en
    }

    proyectos {
        TEXT id PK
        TEXT cliente_id FK
        TEXT codigo UK
        TEXT nombre
        TEXT descripcion
        TEXT estado
        TEXT fecha_entrega_estimada
        TEXT creado_por FK
        TEXT creado_en
    }

    materiales {
        TEXT id PK
        TEXT codigo UK
        TEXT nombre
        TEXT categoria
        TEXT unidad
        REAL costo_unitario_usd
        INTEGER activo
        TEXT actualizado_en
    }

    comandas {
        TEXT id PK
        TEXT codigo UK
        TEXT proyecto_id FK
        TEXT cliente_id FK
        TEXT titulo
        TEXT tipo_trabajo
        TEXT estado
        TEXT prioridad
        TEXT especificacion_3d_json
        TEXT resumen_publico
        TEXT notas_internas
        REAL costo_directo_usd
        REAL margen_pct
        REAL precio_venta_usd
        INTEGER progreso_pct
        TEXT fecha_entrega_estimada
        TEXT creado_por FK
        TEXT creado_en
        TEXT actualizado_en
    }

    comanda_items {
        TEXT id PK
        TEXT comanda_id FK
        INTEGER orden
        TEXT titulo
        TEXT descripcion
        TEXT rol_id FK
        TEXT trabajador_asignado_id FK
        TEXT estado
        INTEGER visible_cliente
        TEXT actualizado_por FK
        TEXT completado_en
        TEXT actualizado_en
    }

    comanda_materiales {
        TEXT id PK
        TEXT comanda_id FK
        TEXT material_id FK
        TEXT material_nombre_snapshot
        TEXT unidad_snapshot
        REAL cantidad
        REAL costo_unitario_snapshot_usd
        REAL subtotal_snapshot_usd
        TEXT creado_en
    }

    adjuntos {
        TEXT id PK
        TEXT proyecto_id FK
        TEXT comanda_id FK
        TEXT nombre
        TEXT url
        TEXT proveedor
        TEXT tipo
        INTEGER visible_cliente
        TEXT subido_por FK
        TEXT creado_en
    }

    auditoria_comandas {
        TEXT id PK
        TEXT comanda_id FK
        TEXT item_id FK
        TEXT actor_trabajador_id FK
        TEXT actor_rol_codigo
        TEXT accion
        TEXT estado_anterior
        TEXT estado_nuevo
        TEXT detalle
        TEXT creado_en
    }
```

---

## 2. Diccionario de Tablas, Constraints e Índices

### 2.1 `roles`
Catálogo de permisos y orden en el flujo operativo del taller (9 roles).
- **PK**: `id` (`TEXT` UUID)
- **UNIQUE**: `codigo`
- **CHECK**:
  - `codigo IN ('administrador','ayudante_auxiliar','fabricador','dtf','disenador','instalador','armador','plotter','atencion_cliente')`
  - `es_admin IN (0, 1)`
  - `puede_crear_comandas IN (0, 1)`
  - `puede_ver_costos IN (0, 1)`

### 2.2 `trabajadores`
Cuentas del personal interno (1 administrador + plazas operativas).
- **PK**: `id`
- **UNIQUE**: `usuario`, `email`
- **FK**: `rol_id -> roles(id)`
- **CHECK**: `activo IN (0, 1)`
- **Seguridad**: `password_hash` almacena `scrypt$<saltHex16B>$<hashHex64B>`. Nunca se guarda texto plano.
- **Índice**: `idx_trabajadores_rol_id (rol_id)`

### 2.3 `sesiones`
Tokens de sesión activos/revocados (se persiste únicamente el hash del token).
- **PK**: `id`
- **UNIQUE**: `token_hash`
- **FK**: `trabajador_id -> trabajadores(id) ON DELETE CASCADE`
- **Índices**: `idx_sesiones_trabajador_id (trabajador_id)`, `idx_sesiones_token_hash (token_hash)`

### 2.4 `clientes`
Directorio comercial de clientes. `notas_internas` nunca se expone en consultas públicas.
- **PK**: `id`

### 2.5 `proyectos`
Agrupación lógica de una o varias comandas para un cliente.
- **PK**: `id`
- **UNIQUE**: `codigo` (ej. `PRY-2026-0001`)
- **FK**: `cliente_id -> clientes(id)`, `creado_por -> trabajadores(id)`
- **CHECK**: `estado IN ('planificacion','en_produccion','instalacion','completado','cancelado')`
- **Índices**: `idx_proyectos_cliente_id (cliente_id)`, `idx_proyectos_creado_por (creado_por)`

### 2.6 `materiales`
Catálogo maestro de insumos y costos unitarios base en USD.
- **PK**: `id`
- **UNIQUE**: `codigo`
- **CHECK**: `costo_unitario_usd >= 0`, `activo IN (0, 1)`
- **Índice**: `idx_materiales_categoria (categoria)`

### 2.7 `comandas`
Órdenes de trabajo / producción con seguimiento y opcional especificación 3D (`SignSpec` serializado).
- **PK**: `id`
- **UNIQUE**: `codigo` (ej. `CMD-2026-0001`)
- **FK**: `proyecto_id -> proyectos(id)`, `cliente_id -> clientes(id)`, `creado_por -> trabajadores(id)`
- **CHECK**:
  - `tipo_trabajo IN ('fachada','corporeos','cajaluz','neon','banner','sticker','pendon','dtf','plotter','otro')`
  - `estado IN ('pendiente','en_progreso','lista','entregada','cancelada')`
  - `prioridad IN ('baja','normal','alta','urgente')`
  - `costo_directo_usd >= 0`, `margen_pct >= 0`, `precio_venta_usd >= 0`
  - `progreso_pct BETWEEN 0 AND 100`
- **Índices**: `idx_comandas_codigo`, `idx_comandas_proyecto_id`, `idx_comandas_cliente_id`, `idx_comandas_creado_por`, `idx_comandas_estado`

### 2.8 `comanda_items`
Pasos de checklist por rol dentro de cada comanda.
- **PK**: `id`
- **FK**:
  - `comanda_id -> comandas(id) ON DELETE CASCADE`
  - `rol_id -> roles(id)`
  - `trabajador_asignado_id -> trabajadores(id)`
  - `actualizado_por -> trabajadores(id)`
- **CHECK**: `estado IN ('pendiente','en_progreso','completado')`, `visible_cliente IN (0, 1)`
- **Índices**: `idx_comanda_items_comanda_id`, `idx_comanda_items_rol_id`, `idx_comanda_items_trabajador_asignado_id`, `idx_comanda_items_actualizado_por`, `idx_comanda_items_estado`

### 2.9 `comanda_materiales`
Desglose de materiales consumidos/cotizados en una comanda con **snapshot histórico**.
- **PK**: `id`
- **FK**: `comanda_id -> comandas(id) ON DELETE CASCADE`, `material_id -> materiales(id)`
- **CHECK**: `cantidad > 0`, `costo_unitario_snapshot_usd >= 0`, `subtotal_snapshot_usd >= 0`
- **Índices**: `idx_comanda_materiales_comanda_id`, `idx_comanda_materiales_material_id`

### 2.10 `adjuntos`
Enlaces externos (Google Drive, Dropbox, etc.) asociados a proyecto, comanda o ambos.
- **PK**: `id`
- **FK**:
  - `proyecto_id -> proyectos(id) ON DELETE CASCADE`
  - `comanda_id -> comandas(id) ON DELETE CASCADE`
  - `subido_por -> trabajadores(id)`
- **CHECK**:
  - `proveedor IN ('google_drive','dropbox','externo','otro')`
  - `tipo IN ('arte','plano','foto_sitio','referencia','entrega','otro')`
  - `visible_cliente IN (0, 1)`
  - `proyecto_id IS NOT NULL OR comanda_id IS NOT NULL`
- **Índices**: `idx_adjuntos_proyecto_id`, `idx_adjuntos_comanda_id`, `idx_adjuntos_subido_por`

### 2.11 `auditoria_comandas`
Bitácora inmutable de cambios de estado y acciones sobre comandas e ítems.
- **PK**: `id`
- **FK**:
  - `comanda_id -> comandas(id) ON DELETE CASCADE`
  - `item_id -> comanda_items(id) ON DELETE SET NULL`
  - `actor_trabajador_id -> trabajadores(id)`
- **Índices**: `idx_auditoria_comandas_comanda_creado (comanda_id, creado_en)`, `idx_auditoria_comandas_item_id`, `idx_auditoria_comandas_actor_trabajador_id`

---

## 3. Política de Snapshot de Costos (`comanda_materiales`)

Los precios de insumos (`materiales.costo_unitario_usd`) cambian con el tiempo. Para preservar la integridad contable e histórica de las comandas ya emitidas:

1. Al agregar o recalcular materiales de una comanda, se copian en `comanda_materiales`:
   - `material_nombre_snapshot`
   - `unidad_snapshot`
   - `costo_unitario_snapshot_usd`
   - `subtotal_snapshot_usd` (`round(cantidad * costo_unitario_snapshot_usd, 2)`)
2. Las actualizaciones posteriores en `materiales` **no alteran** las comandas pasadas ni sus `costo_directo_usd` / `precio_venta_usd`.
3. `comanda_materiales.material_id` mantiene la referencia al catálogo maestro para trazabilidad y reportes agregados de consumo.

---

## 4. Nota sobre la 9.ª Plaza Operativa (`auxiliar2`)

El seed actual crea **10 trabajadores**:
- **1 administrador** (`admin`).
- **8 roles operativos confirmados**: `atencion`, `disenador`, `plotter`, `dtf`, `fabricador`, `armador`, `auxiliar`, `instalador`.
- **1 plaza operativa tentativa adicional**: `auxiliar2` (`rol = ayudante_auxiliar`, nombre `"Auxiliar 2 (Plaza por confirmar)"`).

> Esta 9.ª plaza operativa se mantiene marcada explícitamente como **tentativa** hasta confirmar con la gerencia de Agencia Pugblicidad si corresponde a un segundo `ayudante_auxiliar` o a otra especialidad (por ejemplo, segundo instalador o armador). Si cambia, basta con actualizar `trabajadores.rol_id` y `nombre` sin modificar el esquema.

---

## 5. Ejecución y Semilla Idempotente

```powershell
pnpm.cmd exec tsx server/src/db/seed.ts
```

- Por defecto crea/actualiza `server/data/pugblicidad.sqlite` (ignorado en `.gitignore`).
- Acepta la variable de entorno `DATABASE_PATH` para apuntar a otro archivo (o `:memory:`).
- Es 100% idempotente: en la primera corrida devuelve `"seeded": true`; en ejecuciones posteriores devuelve `"seeded": false` sin duplicar filas ni sobrescribir datos.

---

## 6. Guía de Migración a PostgreSQL / Supabase

El esquema fue redactado para que el traspaso a PostgreSQL/Supabase requiera únicamente ajustes de tipos y políticas de seguridad:

### 6.1 Mapeo de Tipos

| SQLite (actual) | PostgreSQL / Supabase | Notas |
|---|---|---|
| `TEXT PRIMARY KEY` (UUID v4) | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` | Los IDs existentes son UUID válidos y se preservan intactos. |
| `TEXT` (ISO-8601 UTC) | `TIMESTAMPTZ NOT NULL DEFAULT now()` | Todas las fechas ya usan formato UTC con sufijo `Z`. |
| `INTEGER CHECK (x IN (0, 1))` | `BOOLEAN NOT NULL DEFAULT false` | Convertir `0 -> false`, `1 -> true`. |
| `REAL CHECK (x >= 0)` | `NUMERIC(12,2) CHECK (x >= 0)` | Evita errores de redondeo de punto flotante en USD. |
| `TEXT` (`especificacion_3d_json`) | `JSONB` | Permite índices GIN y consultas directas sobre `SignSpec`. |
| `CHECK (col IN (...))` | `CHECK (...)` o `ENUM` | Se recomienda mantener `CHECK` para facilitar evolución sin locks. |

### 6.2 Políticas RLS (Row Level Security) Recomendadas en Supabase

Activar `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` en todas las tablas y vincular `trabajadores` con `auth.users(id)` (o claims JWT personalizados `rol_codigo`, `es_admin`):

- **`roles` y `materiales`**:
  - `SELECT`: `roles` para todo usuario autenticado; `materiales` solo si `es_admin = true` o `puede_ver_costos = true`.
  - `INSERT / UPDATE / DELETE`: solo `es_admin = true`.
- **`trabajadores` y `sesiones`**:
  - Con Supabase Auth, `sesiones` queda reemplazada por el manejo nativo de JWT/refresh tokens.
  - `trabajadores`: cada usuario lee su propio perfil; solo `es_admin = true` administra la tabla.
- **`clientes`, `proyectos`, `comandas`**:
  - `SELECT`: personal autenticado (ocultando `costo_directo_usd`, `margen_pct`, `precio_venta_usd` y `notas_internas` mediante vista o RPC si `puede_ver_costos = false`).
  - `INSERT / UPDATE`: `es_admin = true` o `puede_crear_comandas = true` (`atencion_cliente`).
- **`comanda_items`**:
  - `SELECT`: todo trabajador autenticado.
  - `UPDATE`: `es_admin = true` o el trabajador cuyo `rol_id` coincide con `comanda_items.rol_id` (o está asignado en `trabajador_asignado_id`).
- **`comanda_materiales`**:
  - Acceso completo solo para `es_admin = true` o `puede_ver_costos = true`.
- **`adjuntos`**:
  - `SELECT`: todo trabajador autenticado.
  - `INSERT / DELETE`: `es_admin = true`, `atencion_cliente`, o el propio `subido_por`.
- **`auditoria_comandas`**:
  - Solo lectura (`SELECT`) para `es_admin = true` o `atencion_cliente`.
  - `INSERT` exclusivo vía trigger `SECURITY DEFINER` o backend con `service_role`. Prohibir `UPDATE / DELETE`.

### 6.3 Acceso Público de Seguimiento por Código (sin exponer costos ni notas)

En lugar de abrir `SELECT` directo para el rol `anon`, exponer una **función RPC `SECURITY DEFINER`** (ej. `obtener_seguimiento_comanda(p_codigo TEXT)`) que:
1. Busque exactamente por `comandas.codigo = p_codigo`.
2. Retorne únicamente campos públicos: `codigo`, `titulo`, `tipo_trabajo`, `estado`, `resumen_publico`, `progreso_pct`, `fecha_entrega_estimada`, `especificacion_3d_json`, pasos de `comanda_items` con `visible_cliente = true` (solo `orden`, `titulo`, `estado`, `completado_en`) y `adjuntos` con `visible_cliente = true` (solo `nombre`, `url`, `tipo`).
3. Nunca devuelva `notas_internas`, `costo_directo_usd`, `margen_pct`, `precio_venta_usd`, `comanda_materiales`, `auditoria_comandas` ni datos sensibles del cliente.
