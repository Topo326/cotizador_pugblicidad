import type { SqlDatabase } from '../db/database.js';
import { hashPassword } from '../db/password.js';
import { badRequest, conflict, notFound } from '../errors.js';
import type {
  ClienteRecord,
  EmpleadoSummary,
  MaterialRecord,
  ProyectoRecord,
  RoleCode,
  RoleInfo,
} from '../types.js';
import { isUniqueConstraintError, roundUsd } from '../utils/validation.js';

interface RoleRow {
  id: number;
  codigo: RoleCode;
  nombre: string;
  descripcion: string | null;
  es_admin: number;
  puede_crear_comandas: number;
  puede_ver_costos: number;
}

interface EmpleadoRow {
  id: number;
  rol_id: number;
  rol_codigo: RoleCode;
  rol_nombre: string;
  nombre: string;
  usuario: string;
  activo: number;
  created_at: string;
}

interface ClienteRow {
  id: number;
  nombre: string;
  documento: string | null;
  telefono: string | null;
  email: string | null;
  created_at: string;
}

interface ProyectoRow {
  id: number;
  cliente_id: number;
  cliente_nombre: string;
  nombre: string;
  descripcion: string | null;
  created_at: string;
}

interface MaterialRow {
  id: number;
  nombre: string;
  unidad: string;
  costo_unitario_actual: number;
  activo: number;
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
  };
}

function mapEmpleado(row: EmpleadoRow): EmpleadoSummary {
  return {
    id: row.id,
    rolId: row.rol_id,
    rolCodigo: row.rol_codigo,
    rolNombre: row.rol_nombre,
    nombre: row.nombre,
    usuario: row.usuario,
    activo: row.activo === 1,
    createdAt: row.created_at,
  };
}

function mapCliente(row: ClienteRow, includeContact: boolean): ClienteRecord {
  const base: ClienteRecord = {
    id: row.id,
    nombre: row.nombre,
    createdAt: row.created_at,
  };
  if (includeContact) {
    base.documento = row.documento;
    base.telefono = row.telefono;
    base.email = row.email;
  }
  return base;
}

function mapProyecto(row: ProyectoRow): ProyectoRecord {
  return {
    id: row.id,
    clienteId: row.cliente_id,
    clienteNombre: row.cliente_nombre,
    nombre: row.nombre,
    descripcion: row.descripcion,
    createdAt: row.created_at,
  };
}

function mapMaterial(row: MaterialRow, includeCost: boolean): MaterialRecord {
  const base: MaterialRecord = {
    id: row.id,
    nombre: row.nombre,
    unidad: row.unidad,
    activo: row.activo === 1,
  };
  if (includeCost) {
    base.costoUnitarioActual = row.costo_unitario_actual;
  }
  return base;
}

export interface CreateEmpleadoRepoInput {
  nombre: string;
  usuario: string;
  password: string;
  rolId?: number;
  rolCodigo?: RoleCode;
  activo?: boolean;
}

export interface UpdateEmpleadoRepoInput {
  nombre?: string;
  password?: string;
  rolId?: number;
  rolCodigo?: RoleCode;
  activo?: boolean;
}

export interface CreateClienteRepoInput {
  nombre: string;
  documento?: string | null;
  telefono?: string | null;
  email?: string | null;
}

export interface CreateProyectoRepoInput {
  clienteId: number;
  nombre: string;
  descripcion?: string | null;
}

export interface CreateMaterialRepoInput {
  nombre: string;
  unidad: string;
  costoUnitarioActual: number;
  activo?: boolean;
}

export interface UpdateMaterialRepoInput {
  nombre?: string;
  unidad?: string;
  costoUnitarioActual?: number;
  activo?: boolean;
}

export class CatalogRepository {
  constructor(private readonly db: SqlDatabase) {}

  // --- Roles ---

  listRoles(): RoleInfo[] {
    const rows = this.db
      .prepare<RoleRow>(
        `SELECT id, codigo, nombre, descripcion, es_admin, puede_crear_comandas, puede_ver_costos
         FROM roles
         ORDER BY id ASC`,
      )
      .all();
    return rows.map(mapRole);
  }

  findRoleById(id: number): RoleInfo | null {
    const row = this.db
      .prepare<RoleRow, [number]>(
        `SELECT id, codigo, nombre, descripcion, es_admin, puede_crear_comandas, puede_ver_costos
         FROM roles WHERE id = ?`,
      )
      .get(id);
    return row ? mapRole(row) : null;
  }

  findRoleByCodigo(codigo: RoleCode): RoleInfo | null {
    const row = this.db
      .prepare<RoleRow, [string]>(
        `SELECT id, codigo, nombre, descripcion, es_admin, puede_crear_comandas, puede_ver_costos
         FROM roles WHERE codigo = ?`,
      )
      .get(codigo);
    return row ? mapRole(row) : null;
  }

  private resolveRoleId(rolId?: number, rolCodigo?: RoleCode): number {
    if (rolId !== undefined) {
      const role = this.findRoleById(rolId);
      if (!role) throw badRequest('El rol especificado no existe.');
      return role.id;
    }
    if (rolCodigo !== undefined) {
      const role = this.findRoleByCodigo(rolCodigo);
      if (!role) throw badRequest(`El rol "${rolCodigo}" no existe.`);
      return role.id;
    }
    throw badRequest('Debe especificar rolId o rolCodigo.');
  }

  // --- Empleados ---

  listEmpleados(): EmpleadoSummary[] {
    const rows = this.db
      .prepare<EmpleadoRow>(
        `SELECT e.id, e.rol_id, r.codigo AS rol_codigo, r.nombre AS rol_nombre,
                e.nombre, e.usuario, e.activo, e.created_at
         FROM empleados e
         INNER JOIN roles r ON r.id = e.rol_id
         ORDER BY r.id ASC, e.nombre ASC`,
      )
      .all();
    return rows.map(mapEmpleado);
  }

  findEmpleadoById(id: number): EmpleadoSummary | null {
    const row = this.db
      .prepare<EmpleadoRow, [number]>(
        `SELECT e.id, e.rol_id, r.codigo AS rol_codigo, r.nombre AS rol_nombre,
                e.nombre, e.usuario, e.activo, e.created_at
         FROM empleados e
         INNER JOIN roles r ON r.id = e.rol_id
         WHERE e.id = ?`,
      )
      .get(id);
    return row ? mapEmpleado(row) : null;
  }

  createEmpleado(input: CreateEmpleadoRepoInput): EmpleadoSummary {
    const rolId = this.resolveRoleId(input.rolId, input.rolCodigo);
    const now = new Date().toISOString();
    const passwordHash = hashPassword(input.password);
    const activo = input.activo === false ? 0 : 1;

    let newId: number;
    try {
      const res = this.db
        .prepare(
          `INSERT INTO empleados (rol_id, nombre, usuario, password_hash, activo, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(
          rolId,
          input.nombre.trim(),
          input.usuario.trim().toLowerCase(),
          passwordHash,
          activo,
          now,
        );
      newId = Number(res.lastInsertRowid);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw conflict('Ya existe un empleado con ese usuario.');
      }
      throw err;
    }

    return this.findEmpleadoById(newId)!;
  }

  updateEmpleado(id: number, input: UpdateEmpleadoRepoInput): EmpleadoSummary {
    const existing = this.findEmpleadoById(id);
    if (!existing) {
      throw notFound('Empleado no encontrado.');
    }

    const sets: string[] = [];
    const params: unknown[] = [];

    if (input.nombre !== undefined) {
      sets.push('nombre = ?');
      params.push(input.nombre.trim());
    }
    if (input.password !== undefined) {
      if (input.password.length < 6) {
        throw badRequest('La contraseña debe tener al menos 6 caracteres.');
      }
      sets.push('password_hash = ?');
      params.push(hashPassword(input.password));
    }
    if (input.rolId !== undefined || input.rolCodigo !== undefined) {
      sets.push('rol_id = ?');
      params.push(this.resolveRoleId(input.rolId, input.rolCodigo));
    }
    if (input.activo !== undefined) {
      sets.push('activo = ?');
      params.push(input.activo ? 1 : 0);
    }

    if (sets.length === 0) {
      return existing;
    }

    params.push(id);
    this.db
      .prepare(`UPDATE empleados SET ${sets.join(', ')} WHERE id = ?`)
      .run(...params);

    return this.findEmpleadoById(id)!;
  }

  // --- Clientes ---

  listClientes(includeContact: boolean): ClienteRecord[] {
    const rows = this.db
      .prepare<ClienteRow>(
        `SELECT id, nombre, documento, telefono, email, created_at
         FROM clientes
         ORDER BY nombre ASC`,
      )
      .all();
    return rows.map((row) => mapCliente(row, includeContact));
  }

  findClienteById(id: number, includeContact: boolean): ClienteRecord | null {
    const row = this.db
      .prepare<ClienteRow, [number]>(
        `SELECT id, nombre, documento, telefono, email, created_at
         FROM clientes WHERE id = ?`,
      )
      .get(id);
    return row ? mapCliente(row, includeContact) : null;
  }

  createCliente(input: CreateClienteRepoInput): ClienteRecord {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO clientes (nombre, documento, telefono, email, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        input.nombre.trim(),
        input.documento ?? null,
        input.telefono ?? null,
        input.email ?? null,
        now,
      );

    return this.findClienteById(Number(res.lastInsertRowid), true)!;
  }

  // --- Proyectos ---

  listProyectos(): ProyectoRecord[] {
    const rows = this.db
      .prepare<ProyectoRow>(
        `SELECT p.id, p.cliente_id, c.nombre AS cliente_nombre, p.nombre,
                p.descripcion, p.created_at
         FROM proyectos p
         INNER JOIN clientes c ON c.id = p.cliente_id
         ORDER BY p.created_at DESC, p.id DESC`,
      )
      .all();
    return rows.map(mapProyecto);
  }

  findProyectoById(id: number): ProyectoRecord | null {
    const row = this.db
      .prepare<ProyectoRow, [number]>(
        `SELECT p.id, p.cliente_id, c.nombre AS cliente_nombre, p.nombre,
                p.descripcion, p.created_at
         FROM proyectos p
         INNER JOIN clientes c ON c.id = p.cliente_id
         WHERE p.id = ?`,
      )
      .get(id);
    return row ? mapProyecto(row) : null;
  }

  createProyecto(input: CreateProyectoRepoInput): ProyectoRecord {
    const cliente = this.findClienteById(input.clienteId, false);
    if (!cliente) {
      throw badRequest('El cliente especificado no existe.');
    }

    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO proyectos (cliente_id, nombre, descripcion, created_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(input.clienteId, input.nombre.trim(), input.descripcion ?? null, now);

    return this.findProyectoById(Number(res.lastInsertRowid))!;
  }

  // --- Materiales ---

  listMateriales(includeCost: boolean): MaterialRecord[] {
    const rows = this.db
      .prepare<MaterialRow>(
        `SELECT id, nombre, unidad, costo_unitario_actual, activo
         FROM materiales
         ORDER BY nombre ASC`,
      )
      .all();
    return rows.map((row) => mapMaterial(row, includeCost));
  }

  findMaterialById(id: number, includeCost: boolean): MaterialRecord | null {
    const row = this.db
      .prepare<MaterialRow, [number]>(
        `SELECT id, nombre, unidad, costo_unitario_actual, activo
         FROM materiales WHERE id = ?`,
      )
      .get(id);
    return row ? mapMaterial(row, includeCost) : null;
  }

  createMaterial(input: CreateMaterialRepoInput): MaterialRecord {
    const activo = input.activo === false ? 0 : 1;
    let newId: number;
    try {
      const res = this.db
        .prepare(
          `INSERT INTO materiales (nombre, unidad, costo_unitario_actual, activo)
           VALUES (?, ?, ?, ?)`,
        )
        .run(
          input.nombre.trim(),
          input.unidad.trim(),
          roundUsd(input.costoUnitarioActual),
          activo,
        );
      newId = Number(res.lastInsertRowid);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw conflict('Ya existe un material con ese nombre.');
      }
      throw err;
    }

    return this.findMaterialById(newId, true)!;
  }

  updateMaterial(id: number, input: UpdateMaterialRepoInput): MaterialRecord {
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
    if (input.unidad !== undefined) {
      sets.push('unidad = ?');
      params.push(input.unidad.trim());
    }
    if (input.costoUnitarioActual !== undefined) {
      sets.push('costo_unitario_actual = ?');
      params.push(roundUsd(input.costoUnitarioActual));
    }
    if (input.activo !== undefined) {
      sets.push('activo = ?');
      params.push(input.activo ? 1 : 0);
    }

    if (sets.length === 0) {
      return existing;
    }

    params.push(id);
    try {
      this.db
        .prepare(`UPDATE materiales SET ${sets.join(', ')} WHERE id = ?`)
        .run(...params);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw conflict('Ya existe otro material con ese nombre.');
      }
      throw err;
    }

    return this.findMaterialById(id, true)!;
  }
}
