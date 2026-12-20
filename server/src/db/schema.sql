-- =============================================================================
-- Agencia Pugblicidad — Esquema relacional SQLite (compatible PostgreSQL/Supabase)
-- Convenciones:
--   - PKs TEXT con formato UUID v4 (migrable 1:1 a UUID en PostgreSQL).
--   - Timestamps TEXT en ISO-8601 UTC (migrable 1:1 a TIMESTAMPTZ).
--   - Booleanos INTEGER 0/1 con CHECK (migrable a BOOLEAN).
--   - Montos USD REAL >= 0 (migrable a NUMERIC(12,2)).
--   - JSON en TEXT (migrable a JSONB).
--   - Script 100% idempotente.
-- =============================================================================

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  codigo TEXT UNIQUE NOT NULL CHECK (
    codigo IN (
      'administrador',
      'ayudante_auxiliar',
      'fabricador',
      'dtf',
      'disenador',
      'instalador',
      'armador',
      'plotter',
      'atencion_cliente'
    )
  ),
  nombre TEXT NOT NULL,
  descripcion TEXT,
  es_admin INTEGER NOT NULL DEFAULT 0 CHECK (es_admin IN (0, 1)),
  puede_crear_comandas INTEGER NOT NULL DEFAULT 0 CHECK (puede_crear_comandas IN (0, 1)),
  puede_ver_costos INTEGER NOT NULL DEFAULT 0 CHECK (puede_ver_costos IN (0, 1)),
  orden_flujo INTEGER NOT NULL,
  creado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trabajadores (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  usuario TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  rol_id TEXT NOT NULL REFERENCES roles(id),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sesiones (
  id TEXT PRIMARY KEY,
  token_hash TEXT UNIQUE NOT NULL,
  trabajador_id TEXT NOT NULL REFERENCES trabajadores(id) ON DELETE CASCADE,
  expira_en TEXT NOT NULL,
  revocada_en TEXT,
  creado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clientes (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  empresa TEXT,
  telefono TEXT,
  email TEXT,
  notas_internas TEXT,
  creado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS proyectos (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES clientes(id),
  codigo TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL,
  descripcion TEXT,
  estado TEXT NOT NULL DEFAULT 'planificacion' CHECK (
    estado IN (
      'planificacion',
      'en_produccion',
      'instalacion',
      'completado',
      'cancelado'
    )
  ),
  fecha_entrega_estimada TEXT,
  creado_por TEXT REFERENCES trabajadores(id),
  creado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS materiales (
  id TEXT PRIMARY KEY,
  codigo TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL,
  categoria TEXT NOT NULL,
  unidad TEXT NOT NULL,
  costo_unitario_usd REAL NOT NULL CHECK (costo_unitario_usd >= 0),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  actualizado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS comandas (
  id TEXT PRIMARY KEY,
  codigo TEXT UNIQUE NOT NULL,
  proyecto_id TEXT NOT NULL REFERENCES proyectos(id),
  cliente_id TEXT NOT NULL REFERENCES clientes(id),
  titulo TEXT NOT NULL,
  tipo_trabajo TEXT NOT NULL CHECK (
    tipo_trabajo IN (
      'fachada',
      'corporeos',
      'cajaluz',
      'neon',
      'banner',
      'sticker',
      'pendon',
      'dtf',
      'plotter',
      'otro'
    )
  ),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (
    estado IN ('pendiente', 'en_progreso', 'lista', 'entregada', 'cancelada')
  ),
  prioridad TEXT NOT NULL DEFAULT 'normal' CHECK (
    prioridad IN ('baja', 'normal', 'alta', 'urgente')
  ),
  especificacion_3d_json TEXT,
  resumen_publico TEXT,
  notas_internas TEXT,
  costo_directo_usd REAL NOT NULL DEFAULT 0 CHECK (costo_directo_usd >= 0),
  margen_pct REAL NOT NULL DEFAULT 0 CHECK (margen_pct >= 0),
  precio_venta_usd REAL NOT NULL DEFAULT 0 CHECK (precio_venta_usd >= 0),
  progreso_pct INTEGER NOT NULL DEFAULT 0 CHECK (progreso_pct BETWEEN 0 AND 100),
  fecha_entrega_estimada TEXT,
  creado_por TEXT REFERENCES trabajadores(id),
  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS comanda_items (
  id TEXT PRIMARY KEY,
  comanda_id TEXT NOT NULL REFERENCES comandas(id) ON DELETE CASCADE,
  orden INTEGER NOT NULL,
  titulo TEXT NOT NULL,
  descripcion TEXT,
  rol_id TEXT NOT NULL REFERENCES roles(id),
  trabajador_asignado_id TEXT REFERENCES trabajadores(id),
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (
    estado IN ('pendiente', 'en_progreso', 'completado')
  ),
  visible_cliente INTEGER NOT NULL DEFAULT 1 CHECK (visible_cliente IN (0, 1)),
  actualizado_por TEXT REFERENCES trabajadores(id),
  completado_en TEXT,
  actualizado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS comanda_materiales (
  id TEXT PRIMARY KEY,
  comanda_id TEXT NOT NULL REFERENCES comandas(id) ON DELETE CASCADE,
  material_id TEXT NOT NULL REFERENCES materiales(id),
  material_nombre_snapshot TEXT NOT NULL,
  unidad_snapshot TEXT NOT NULL,
  cantidad REAL NOT NULL CHECK (cantidad > 0),
  costo_unitario_snapshot_usd REAL NOT NULL CHECK (costo_unitario_snapshot_usd >= 0),
  subtotal_snapshot_usd REAL NOT NULL CHECK (subtotal_snapshot_usd >= 0),
  creado_en TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS adjuntos (
  id TEXT PRIMARY KEY,
  proyecto_id TEXT REFERENCES proyectos(id) ON DELETE CASCADE,
  comanda_id TEXT REFERENCES comandas(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  url TEXT NOT NULL,
  proveedor TEXT NOT NULL DEFAULT 'google_drive' CHECK (
    proveedor IN ('google_drive', 'dropbox', 'externo', 'otro')
  ),
  tipo TEXT NOT NULL DEFAULT 'arte' CHECK (
    tipo IN ('arte', 'plano', 'foto_sitio', 'referencia', 'entrega', 'otro')
  ),
  visible_cliente INTEGER NOT NULL DEFAULT 0 CHECK (visible_cliente IN (0, 1)),
  subido_por TEXT REFERENCES trabajadores(id),
  creado_en TEXT NOT NULL,
  CHECK (proyecto_id IS NOT NULL OR comanda_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS auditoria_comandas (
  id TEXT PRIMARY KEY,
  comanda_id TEXT NOT NULL REFERENCES comandas(id) ON DELETE CASCADE,
  item_id TEXT REFERENCES comanda_items(id) ON DELETE SET NULL,
  actor_trabajador_id TEXT REFERENCES trabajadores(id),
  actor_rol_codigo TEXT NOT NULL,
  accion TEXT NOT NULL,
  estado_anterior TEXT,
  estado_nuevo TEXT,
  detalle TEXT,
  creado_en TEXT NOT NULL
);

-- =============================================================================
-- Índices (todas las claves foráneas + columnas de consulta frecuente)
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_trabajadores_rol_id
  ON trabajadores(rol_id);

CREATE INDEX IF NOT EXISTS idx_sesiones_trabajador_id
  ON sesiones(trabajador_id);
CREATE INDEX IF NOT EXISTS idx_sesiones_token_hash
  ON sesiones(token_hash);

CREATE INDEX IF NOT EXISTS idx_proyectos_cliente_id
  ON proyectos(cliente_id);
CREATE INDEX IF NOT EXISTS idx_proyectos_creado_por
  ON proyectos(creado_por);

CREATE INDEX IF NOT EXISTS idx_materiales_categoria
  ON materiales(categoria);

CREATE INDEX IF NOT EXISTS idx_comandas_codigo
  ON comandas(codigo);
CREATE INDEX IF NOT EXISTS idx_comandas_proyecto_id
  ON comandas(proyecto_id);
CREATE INDEX IF NOT EXISTS idx_comandas_cliente_id
  ON comandas(cliente_id);
CREATE INDEX IF NOT EXISTS idx_comandas_creado_por
  ON comandas(creado_por);
CREATE INDEX IF NOT EXISTS idx_comandas_estado
  ON comandas(estado);

CREATE INDEX IF NOT EXISTS idx_comanda_items_comanda_id
  ON comanda_items(comanda_id);
CREATE INDEX IF NOT EXISTS idx_comanda_items_rol_id
  ON comanda_items(rol_id);
CREATE INDEX IF NOT EXISTS idx_comanda_items_trabajador_asignado_id
  ON comanda_items(trabajador_asignado_id);
CREATE INDEX IF NOT EXISTS idx_comanda_items_actualizado_por
  ON comanda_items(actualizado_por);
CREATE INDEX IF NOT EXISTS idx_comanda_items_estado
  ON comanda_items(estado);

CREATE INDEX IF NOT EXISTS idx_comanda_materiales_comanda_id
  ON comanda_materiales(comanda_id);
CREATE INDEX IF NOT EXISTS idx_comanda_materiales_material_id
  ON comanda_materiales(material_id);

CREATE INDEX IF NOT EXISTS idx_adjuntos_proyecto_id
  ON adjuntos(proyecto_id);
CREATE INDEX IF NOT EXISTS idx_adjuntos_comanda_id
  ON adjuntos(comanda_id);
CREATE INDEX IF NOT EXISTS idx_adjuntos_subido_por
  ON adjuntos(subido_por);

CREATE INDEX IF NOT EXISTS idx_auditoria_comandas_comanda_creado
  ON auditoria_comandas(comanda_id, creado_en);
CREATE INDEX IF NOT EXISTS idx_auditoria_comandas_item_id
  ON auditoria_comandas(item_id);
CREATE INDEX IF NOT EXISTS idx_auditoria_comandas_actor_trabajador_id
  ON auditoria_comandas(actor_trabajador_id);
