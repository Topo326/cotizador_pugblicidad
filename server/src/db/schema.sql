-- =============================================================================
-- Agencia Pugblicidad — Esquema relacional oficial SQLite (12 tablas)
-- Compatible 1:1 con futura migración a PostgreSQL / Supabase:
--   - INTEGER PRIMARY KEY AUTOINCREMENT  -> SERIAL / GENERATED ALWAYS AS IDENTITY
--   - TEXT (ISO-8601 UTC)                -> TIMESTAMPTZ
--   - INTEGER CHECK (x IN (0, 1))        -> BOOLEAN
--   - REAL CHECK (x >= 0)                -> NUMERIC(12,2)
--   - TEXT (especificacion_3d_json)      -> JSONB
--   - Script 100% idempotente.
-- =============================================================================

PRAGMA foreign_keys = ON;

-- 1. roles
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT UNIQUE NOT NULL,
  nombre TEXT UNIQUE NOT NULL,
  descripcion TEXT,
  es_admin INTEGER NOT NULL DEFAULT 0 CHECK (es_admin IN (0, 1)),
  puede_crear_comandas INTEGER NOT NULL DEFAULT 0 CHECK (puede_crear_comandas IN (0, 1)),
  puede_ver_costos INTEGER NOT NULL DEFAULT 0 CHECK (puede_ver_costos IN (0, 1))
);

-- 2. empleados
CREATE TABLE IF NOT EXISTS empleados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rol_id INTEGER NOT NULL REFERENCES roles(id),
  nombre TEXT NOT NULL,
  usuario TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  created_at TEXT NOT NULL
);

-- 3. sesiones_empleados (logout_at IS NULL = sesión activa)
CREATE TABLE IF NOT EXISTS sesiones_empleados (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  empleado_id INTEGER NOT NULL REFERENCES empleados(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  login_at TEXT NOT NULL,
  logout_at TEXT,
  expires_at TEXT NOT NULL
);

-- 4. clientes
CREATE TABLE IF NOT EXISTS clientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  documento TEXT,
  telefono TEXT,
  email TEXT,
  created_at TEXT NOT NULL
);

-- 5. proyectos
CREATE TABLE IF NOT EXISTS proyectos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  nombre TEXT NOT NULL,
  descripcion TEXT,
  created_at TEXT NOT NULL
);

-- 6. comandas
CREATE TABLE IF NOT EXISTS comandas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo_comanda TEXT UNIQUE NOT NULL,
  proyecto_id INTEGER NOT NULL REFERENCES proyectos(id),
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  estado_general TEXT NOT NULL DEFAULT 'pendiente' CHECK (
    estado_general IN ('pendiente', 'en_proceso', 'completada', 'entregada')
  ),
  notas_internas TEXT,
  especificacion_3d_json TEXT,
  margen_pct REAL NOT NULL DEFAULT 0 CHECK (margen_pct >= 0),
  precio_venta_usd REAL NOT NULL DEFAULT 0 CHECK (precio_venta_usd >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 7. comanda_items
CREATE TABLE IF NOT EXISTS comanda_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  comanda_id INTEGER NOT NULL REFERENCES comandas(id) ON DELETE CASCADE,
  producto TEXT NOT NULL,
  medida TEXT,
  cantidad INTEGER NOT NULL DEFAULT 1 CHECK (cantidad > 0),
  especificaciones TEXT
);

-- 8. comanda_etapas
CREATE TABLE IF NOT EXISTS comanda_etapas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  comanda_id INTEGER NOT NULL REFERENCES comandas(id) ON DELETE CASCADE,
  rol_id INTEGER NOT NULL REFERENCES roles(id),
  nombre_etapa TEXT NOT NULL,
  orden INTEGER NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (
    estado IN ('pendiente', 'en_proceso', 'completada')
  ),
  iniciada_at TEXT,
  completada_at TEXT
);

-- 9. comanda_checklist
CREATE TABLE IF NOT EXISTS comanda_checklist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  etapa_id INTEGER NOT NULL REFERENCES comanda_etapas(id) ON DELETE CASCADE,
  descripcion TEXT NOT NULL,
  completado INTEGER NOT NULL DEFAULT 0 CHECK (completado IN (0, 1)),
  completado_por INTEGER REFERENCES empleados(id),
  completado_at TEXT
);

-- 10. materiales
CREATE TABLE IF NOT EXISTS materiales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT UNIQUE NOT NULL,
  unidad TEXT NOT NULL,
  costo_unitario_actual REAL NOT NULL DEFAULT 0 CHECK (costo_unitario_actual >= 0),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);

-- 11. comanda_materiales
CREATE TABLE IF NOT EXISTS comanda_materiales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  comanda_id INTEGER NOT NULL REFERENCES comandas(id) ON DELETE CASCADE,
  material_id INTEGER NOT NULL REFERENCES materiales(id),
  cantidad REAL NOT NULL CHECK (cantidad > 0),
  costo_unitario_snapshot REAL NOT NULL CHECK (costo_unitario_snapshot >= 0)
);

-- 12. adjuntos
CREATE TABLE IF NOT EXISTS adjuntos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  comanda_id INTEGER NOT NULL REFERENCES comandas(id) ON DELETE CASCADE,
  nombre_archivo TEXT NOT NULL,
  url_externa TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('diseno', 'referencia', 'comprobante')),
  subido_por INTEGER REFERENCES empleados(id),
  created_at TEXT NOT NULL
);

-- =============================================================================
-- Índices (todas las claves foráneas + campos de búsqueda frecuente)
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_empleados_rol_id
  ON empleados(rol_id);
CREATE INDEX IF NOT EXISTS idx_empleados_usuario
  ON empleados(usuario);

CREATE INDEX IF NOT EXISTS idx_sesiones_empleados_token_hash
  ON sesiones_empleados(token_hash);
CREATE INDEX IF NOT EXISTS idx_sesiones_empleados_empleado_id
  ON sesiones_empleados(empleado_id);

CREATE INDEX IF NOT EXISTS idx_proyectos_cliente_id
  ON proyectos(cliente_id);

CREATE INDEX IF NOT EXISTS idx_comandas_codigo_comanda
  ON comandas(codigo_comanda);
CREATE INDEX IF NOT EXISTS idx_comandas_proyecto_id
  ON comandas(proyecto_id);
CREATE INDEX IF NOT EXISTS idx_comandas_cliente_id
  ON comandas(cliente_id);
CREATE INDEX IF NOT EXISTS idx_comandas_estado_general
  ON comandas(estado_general);

CREATE INDEX IF NOT EXISTS idx_comanda_items_comanda_id
  ON comanda_items(comanda_id);

CREATE INDEX IF NOT EXISTS idx_comanda_etapas_comanda_orden
  ON comanda_etapas(comanda_id, orden);
CREATE INDEX IF NOT EXISTS idx_comanda_etapas_rol_id
  ON comanda_etapas(rol_id);
CREATE INDEX IF NOT EXISTS idx_comanda_etapas_estado
  ON comanda_etapas(estado);

CREATE INDEX IF NOT EXISTS idx_comanda_checklist_etapa_id
  ON comanda_checklist(etapa_id);
CREATE INDEX IF NOT EXISTS idx_comanda_checklist_completado_por
  ON comanda_checklist(completado_por);

CREATE INDEX IF NOT EXISTS idx_comanda_materiales_comanda_id
  ON comanda_materiales(comanda_id);
CREATE INDEX IF NOT EXISTS idx_comanda_materiales_material_id
  ON comanda_materiales(material_id);

CREATE INDEX IF NOT EXISTS idx_adjuntos_comanda_id
  ON adjuntos(comanda_id);
CREATE INDEX IF NOT EXISTS idx_adjuntos_subido_por
  ON adjuntos(subido_por);
