import { randomUUID } from 'node:crypto';
import type { SqlDatabase } from '../db/database.js';
import { hashPassword } from '../db/password.js';
import { badRequest, conflict, notFound } from '../errors.js';
import type {
  ClienteRecord,
  MaterialRecord,
  ProyectoEstado,
  ProyectoRecord,
  RoleCode,
  RoleInfo,
  WorkerSummary,
} from '../types.js';
import { isUniqueConstraintError, roundUsd } from '../utils/validation.js';

interface RoleRow {
  id: string;
  codigo: RoleCode;
  nombre: string;
  descripcion: string | null;
  es_admin: number;
  puede_crear_comandas: number;
  puede_ver_costos: number;
  orden_flujo: number;
  creado_en: string;
}

interface WorkerRow {
  id: string;
  nombre: string;
  usuario: string;
  email: string;
  rol_id: string;
  rol_codigo: RoleCode;
  rol_nombre: string;
  activo: number;
  creado_en: string;
  actualizado_en: string;
}

interface ClienteRow {
  id: string;
  nombre: string;
  empresa: string | null;
  telefono: string | null;
  email: string | null;
  notas_internas: string | null;
  creado_en: string;
}

interface ProyectoRow {
  id: string;
  cliente_id: string;
  cliente_nombre: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  estado: ProyectoEstado;
  fecha_entrega_estimada: string | null;
  creado_por: string | null;
  creado_en: string;
}

interface MaterialRow {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string;
  unidad: string;
  costo_unitario_usd: number;
  activo: number;
  actualizado_en: string;
}

function mapRole(row: RoleRow): RoleInfo {
  return {
    id: row.id,
    codigo: row.codigo,
    nombre: row.nombre,
    descripcion: row.descripcion,
    esAdmin: row.es_admin === 1,
    puedeCrearComandas: row.puede_crear_comandas === 1,
    puedeVerCostos: row.puede_ver_costos === 1,
    ordenFlujo: row.orden_flujo,
    creadoEn: row.creado_en,
  };
}

function mapWorker(row: WorkerRow): WorkerSummary {
  return {
    id: row.id,
    nombre: row.nombre,
    usuario: row.usuario,
    email: row.email,
    rolId: row.rol_id,
    rolCodigo: row.rol_codigo,
    rolNombre: row.rol_nombre,
    activo: row.activo === 1,
    creadoEn: row.creado_en,
    actualizadoEn: row.actualizado_en,
  };
}

function mapCliente(row: ClienteRow, includeSensitive: boolean): ClienteRecord {
  const base: ClienteRecord = {
    id: row.id,
    nombre: row.nombre,
    empresa: row.empresa,
    creadoEn: row.creado_en,
  };
  if (includeSensitive) {
    base.telefono = row.telefono;
    base.email = row.email;
    base.notasInternas = row.notas_internas;
  }
  return base;
}

function mapProyecto(row: ProyectoRow): ProyectoRecord {
  return {
    id: row.id,
    clienteId: row.cliente_id,
    clienteNombre: row.cliente_nombre,
    codigo: row.codigo,
    nombre: row.nombre,
    descripcion: row.descripcion,
    estado: row.estado,
    fechaEntregaEstimada: row.fecha_entrega_estimada,
    creadoPor: row.creado_por,
    creadoEn: row.creado_en,
  };
}

function mapMaterial(row: MaterialRow, includeCost: boolean): MaterialRecord {
  const base: MaterialRecord = {
    id: row.id,
    codigo: row.codigo,
    nombre: row.nombre,
    categoria: row.categoria,
    unidad: row.unidad,
    activo: row.activo === 1,
    actualizadoEn: row.actualizado_en,
  };
  if (includeCost) {
    base.costoUnitarioUsd = row.costo_unitario_usd;
  }
  return base;
}

export interface CreateTrabajadorRepoInput {
  nombre: string;
  usuario: string;
  email: string;
  password: string;
  rolId?: string;
  rolCodigo?: RoleCode;
  activo?: boolean;
}

export interface UpdateTrabajadorRepoInput {
  nombre?: string;
  email?: string;
  password?: string;
  rolId?: string;
  rolCodigo?: RoleCode;
  activo?: boolean;
}

export interface CreateClienteRepoInput {
  nombre: string;
  empresa?: string | null;
  telefono?: string | null;
  email?: string | null;
  notasInternas?: string | null;
}

export interface CreateProyectoRepoInput {
  clienteId: string;
  nombre: string;
  descripcion?: string | null;
  estado?: ProyectoEstado;
  fechaEntregaEstimada?: string | null;
}

export interface CreateMaterialRepoInput {
  codigo: string;
  nombre: string;
  categoria: string;
  unidad: string;
  costoUnitarioUsd: number;
  activo?: boolean;
}

export interface UpdateMaterialRepoInput {
  nombre?: string;
  categoria?: string;
  unidad?: string;
  costoUnitarioUsd?: number;
  activo?: boolean;
}

export class CatalogRepository {
  constructor(private readonly db: SqlDatabase) {}

  // --- Roles ---

  listRoles(): RoleInfo[] {
    const rows = this.db
      .prepare<RoleRow>(
        `SELECT id, codigo, nombre, descripcion, es_admin, puede_crear_comandas,
                puede_ver_costos, orden_flujo, creado_en
         FROM roles
         ORDER BY orden_flujo ASC`,
      )
      .all();
    return rows.map(mapRole);
  }

  findRoleById(id: string): RoleInfo | null {
    const row = this.db
      .prepare<RoleRow, [string]>(
        `SELECT id, codigo, nombre, descripcion, es_admin, puede_crear_comandas,
                puede_ver_costos, orden_flujo, creado_en
         FROM roles WHERE id = ?`,
      )
      .get(id);
    return row ? mapRole(row) : null;
  }

  findRoleByCodigo(codigo: RoleCode): RoleInfo | null {
    const row = this.db
      .prepare<RoleRow, [string]>(
        `SELECT id, codigo, nombre, descripcion, es_admin, puede_crear_comandas,
                puede_ver_costos, orden_flujo, creado_en
         FROM roles WHERE codigo = ?`,
      )
      .get(codigo);
    return row ? mapRole(row) : null;
  }

  private resolveRoleId(rolId?: string, rolCodigo?: RoleCode): string {
    if (rolId) {
      const role = this.findRoleById(rolId);
      if (!role) throw badRequest('El rol especificado no existe.');
      return role.id;
    }
    if (rolCodigo) {
      const role = this.findRoleByCodigo(rolCodigo);
      if (!role) throw badRequest(`El rol "${rolCodigo}" no existe.`);
      return role.id;
    }
    throw badRequest('Debe especificar rolId o rolCodigo.');
  }

  // --- Trabajadores ---

  listTrabajadores(): WorkerSummary[] {
    const rows = this.db
      .prepare<WorkerRow>(
        `SELECT t.id, t.nombre, t.usuario, t.email, t.rol_id,
                r.codigo AS rol_codigo, r.nombre AS rol_nombre,
                t.activo, t.creado_en, t.actualizado_en
         FROM trabajadores t
         INNER JOIN roles r ON r.id = t.rol_id
         ORDER BY r.orden_flujo ASC, t.nombre ASC`,
      )
      .all();
    return rows.map(mapWorker);
  }

  findTrabajadorById(id: string): WorkerSummary | null {
    const row = this.db
      .prepare<WorkerRow, [string]>(
        `SELECT t.id, t.nombre, t.usuario, t.email, t.rol_id,
                r.codigo AS rol_codigo, r.nombre AS rol_nombre,
                t.activo, t.creado_en, t.actualizado_en
         FROM trabajadores t
         INNER JOIN roles r ON r.id = t.rol_id
         WHERE t.id = ?`,
      )
      .get(id);
    return row ? mapWorker(row) : null;
  }

  createTrabajador(input: CreateTrabajadorRepoInput): WorkerSummary {
    const rolId = this.resolveRoleId(input.rolId, input.rolCodigo);
    const id = randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(input.password);
    const activo = input.activo === false ? 0 : 1;

    try {
      this.db
        .prepare(
          `INSERT INTO trabajadores
            (id, nombre, usuario, email, password_hash, rol_id, activo, creado_en, actualizado_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          input.nombre.trim(),
          input.usuario.trim().toLowerCase(),
          input.email.trim().toLowerCase(),
          passwordHash,
          rolId,
          activo,
          now,
          now,
        );
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw conflict('Ya existe un trabajador con ese usuario o email.');
      }
      throw err;
    }

    return this.findTrabajadorById(id)!;
  }

  updateTrabajador(id: string, input: UpdateTrabajadorRepoInput): WorkerSummary {
    const existing = this.findTrabajadorById(id);
    if (!existing) {
      throw notFound('Trabajador no encontrado.');
    }

    const sets: string[] = [];
    const params: unknown[] = [];

    if (input.nombre !== undefined) {
      sets.push('nombre = ?');
      params.push(input.nombre.trim());
    }
    if (input.email !== undefined) {
      sets.push('email = ?');
      params.push(input.email.trim().toLowerCase());
    }
    if (input.password !== undefined) {
      if (input.password.length < 6) {
        throw badRequest('La contraseña debe tener al menos 6 caracteres.');
      }
      sets.push('password_hash = ?');
      params.push(hashPassword(input.password));
    }
    if (input.rolId !== undefined || input.rolCodigo !== undefined) {
      const nextRolId = this.resolveRoleId(input.rolId, input.rolCodigo);
      sets.push('rol_id = ?');
      params.push(nextRolId);
    }
    if (input.activo !== undefined) {
      sets.push('activo = ?');
      params.push(input.activo ? 1 : 0);
    }

    if (sets.length === 0) {
      return existing;
    }

    const now = new Date().toISOString();
    sets.push('actualizado_en = ?');
    params.push(now, id);

    try {
      this.db
        .prepare(`UPDATE trabajadores SET ${sets.join(', ')} WHERE id = ?`)
        .run(...params);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw conflict('El email ya está registrado por otro trabajador.');
      }
      throw err;
    }

    return this.findTrabajadorById(id)!;
  }

  // --- Clientes ---

  listClientes(includeSensitive = true): ClienteRecord[] {
    const rows = this.db
      .prepare<ClienteRow>(
        `SELECT id, nombre, empresa, telefono, email, notas_internas, creado_en
         FROM clientes
         ORDER BY nombre ASC`,
      )
      .all();
    return rows.map((row) => mapCliente(row, includeSensitive));
  }

  findClienteById(id: string, includeSensitive = true): ClienteRecord | null {
    const row = this.db
      .prepare<ClienteRow, [string]>(
        `SELECT id, nombre, empresa, telefono, email, notas_internas, creado_en
         FROM clientes WHERE id = ?`,
      )
      .get(id);
    return row ? mapCliente(row, includeSensitive) : null;
  }

  createCliente(input: CreateClienteRepoInput): ClienteRecord {
    const id = randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO clientes (id, nombre, empresa, telefono, email, notas_internas, creado_en)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.nombre.trim(),
        input.empresa ?? null,
        input.telefono ?? null,
        input.email ?? null,
        input.notasInternas ?? null,
        now,
      );

    return this.findClienteById(id, true)!;
  }

  // --- Proyectos ---

  listProyectos(): ProyectoRecord[] {
    const rows = this.db
      .prepare<ProyectoRow>(
        `SELECT p.id, p.cliente_id, c.nombre AS cliente_nombre, p.codigo, p.nombre,
                p.descripcion, p.estado, p.fecha_entrega_estimada, p.creado_por, p.creado_en
         FROM proyectos p
         INNER JOIN clientes c ON c.id = p.cliente_id
         ORDER BY p.creado_en DESC, p.codigo DESC`,
      )
      .all();
    return rows.map(mapProyecto);
  }

  findProyectoById(id: string): ProyectoRecord | null {
    const row = this.db
      .prepare<ProyectoRow, [string]>(
        `SELECT p.id, p.cliente_id, c.nombre AS cliente_nombre, p.codigo, p.nombre,
                p.descripcion, p.estado, p.fecha_entrega_estimada, p.creado_por, p.creado_en
         FROM proyectos p
         INNER JOIN clientes c ON c.id = p.cliente_id
         WHERE p.id = ?`,
      )
      .get(id);
    return row ? mapProyecto(row) : null;
  }

  private nextProyectoCodigo(): string {
    const year = new Date().getUTCFullYear();
    const prefix = `PRY-${year}-`;
    const row = this.db
      .prepare<{ codigo: string }, [string]>(
        `SELECT codigo FROM proyectos WHERE codigo LIKE ? ORDER BY codigo DESC LIMIT 1`,
      )
      .get(`${prefix}%`);

    let nextNum = 1;
    if (row) {
      const tail = Number.parseInt(row.codigo.slice(prefix.length), 10);
      if (Number.isFinite(tail)) nextNum = tail + 1;
    }
    return `${prefix}${String(nextNum).padStart(4, '0')}`;
  }

  createProyecto(input: CreateProyectoRepoInput, actorId: string): ProyectoRecord {
    const cliente = this.findClienteById(input.clienteId, false);
    if (!cliente) {
      throw badRequest('El cliente especificado no existe.');
    }

    const id = randomUUID();
    const now = new Date().toISOString();
    const codigo = this.nextProyectoCodigo();
    const estado: ProyectoEstado = input.estado ?? 'planificacion';

    this.db
      .prepare(
        `INSERT INTO proyectos
          (id, cliente_id, codigo, nombre, descripcion, estado, fecha_entrega_estimada, creado_por, creado_en)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.clienteId,
        codigo,
        input.nombre.trim(),
        input.descripcion ?? null,
        estado,
        input.fechaEntregaEstimada ?? null,
        actorId,
        now,
      );

    return this.findProyectoById(id)!;
  }

  // --- Materiales ---

  listMateriales(includeCost: boolean): MaterialRecord[] {
    const rows = this.db
      .prepare<MaterialRow>(
        `SELECT id, codigo, nombre, categoria, unidad, costo_unitario_usd, activo, actualizado_en
         FROM materiales
         ORDER BY categoria ASC, nombre ASC`,
      )
      .all();
    return rows.map((row) => mapMaterial(row, includeCost));
  }

  findMaterialById(id: string, includeCost: boolean): MaterialRecord | null {
    const row = this.db
      .prepare<MaterialRow, [string]>(
        `SELECT id, codigo, nombre, categoria, unidad, costo_unitario_usd, activo, actualizado_en
         FROM materiales WHERE id = ?`,
      )
      .get(id);
    return row ? mapMaterial(row, includeCost) : null;
  }

  createMaterial(input: CreateMaterialRepoInput): MaterialRecord {
    const id = randomUUID();
    const now = new Date().toISOString();
    const activo = input.activo === false ? 0 : 1;

    try {
      this.db
        .prepare(
          `INSERT INTO materiales
            (id, codigo, nombre, categoria, unidad, costo_unitario_usd, activo, actualizado_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          input.codigo.trim().toUpperCase(),
          input.nombre.trim(),
          input.categoria.trim().toLowerCase(),
          input.unidad.trim(),
          roundUsd(input.costoUnitarioUsd),
          activo,
          now,
        );
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw conflict('Ya existe un material con ese código.');
      }
      throw err;
    }

    return this.findMaterialById(id, true)!;
  }

  updateMaterial(id: string, input: UpdateMaterialRepoInput): MaterialRecord {
    const existing = this.findMaterialById(id, true);
    if (!existing) {
      throw notFound('Material no encontrado.');
    }

    const sets: string[] = [];
    const params: unknown[] = [];

    if (input.nombre !== undefined) {
      sets.push('nombre = ?');
      params.push(input.nombre.trim());
    }
    if (input.categoria !== undefined) {
      sets.push('categoria = ?');
      params.push(input.categoria.trim().toLowerCase());
    }
    if (input.unidad !== undefined) {
      sets.push('unidad = ?');
      params.push(input.unidad.trim());
    }
    if (input.costoUnitarioUsd !== undefined) {
      sets.push('costo_unitario_usd = ?');
      params.push(roundUsd(input.costoUnitarioUsd));
    }
    if (input.activo !== undefined) {
      sets.push('activo = ?');
      params.push(input.activo ? 1 : 0);
    }

    if (sets.length === 0) {
      return existing;
    }

    const now = new Date().toISOString();
    sets.push('actualizado_en = ?');
    params.push(now, id);

    this.db
      .prepare(`UPDATE materiales SET ${sets.join(', ')} WHERE id = ?`)
      .run(...params);

    return this.findMaterialById(id, true)!;
  }
}
