import type { SqlDatabase, SqlValue } from '../db/database.js';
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
    id: Number(row.id),
    codigo: row.codigo,
    nombre: row.nombre,
    descripcion: row.descripcion,
    esAdmin: Number(row.es_admin) === 1,
    puedeCrearComandas: Number(row.puede_crear_comandas) === 1,
    puedeVerCostos: Number(row.puede_ver_costos) === 1,
  };
}

function mapEmpleado(row: EmpleadoRow): EmpleadoSummary {
  return {
    id: Number(row.id),
    rolId: Number(row.rol_id),
    rolCodigo: row.rol_codigo,
    rolNombre: row.rol_nombre,
    nombre: row.nombre,
    usuario: row.usuario,
    activo: Number(row.activo) === 1,
    createdAt: row.created_at,
  };
}

function mapCliente(row: ClienteRow, includeContact: boolean): ClienteRecord {
  const base: ClienteRecord = {
    id: Number(row.id),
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
    id: Number(row.id),
    clienteId: Number(row.cliente_id),
    clienteNombre: row.cliente_nombre,
    nombre: row.nombre,
    descripcion: row.descripcion,
    createdAt: row.created_at,
  };
}

function mapMaterial(row: MaterialRow, includeCost: boolean): MaterialRecord {
  const base: MaterialRecord = {
    id: Number(row.id),
    nombre: row.nombre,
    unidad: row.unidad,
    activo: Number(row.activo) === 1,
  };
  if (includeCost) {
    base.costoUnitarioActual = Number(row.costo_unitario_actual);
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

  async listRoles(): Promise<RoleInfo[]> {
    const rows = await this.db.all<RoleRow>(
      `SELECT id, codigo, nombre, descripcion, es_admin, puede_crear_comandas, puede_ver_costos
       FROM roles
       ORDER BY id ASC`,
    );
    return rows.map(mapRole);
  }

  async findRoleById(id: number): Promise<RoleInfo | null> {
    const row = await this.db.get<RoleRow>(
      `SELECT id, codigo, nombre, descripcion, es_admin, puede_crear_comandas, puede_ver_costos
       FROM roles WHERE id = ?`,
      [id],
    );
    return row ? mapRole(row) : null;
  }

  async findRoleByCodigo(codigo: RoleCode): Promise<RoleInfo | null> {
    const row = await this.db.get<RoleRow>(
      `SELECT id, codigo, nombre, descripcion, es_admin, puede_crear_comandas, puede_ver_costos
       FROM roles WHERE codigo = ?`,
      [codigo],
    );
    return row ? mapRole(row) : null;
  }

  private async resolveRoleId(rolId?: number, rolCodigo?: RoleCode): Promise<number> {
    if (rolId !== undefined) {
      const role = await this.findRoleById(rolId);
      if (!role) throw badRequest('El rol especificado no existe.');
      return role.id;
    }
    if (rolCodigo !== undefined) {
      const role = await this.findRoleByCodigo(rolCodigo);
      if (!role) throw badRequest(`El rol "${rolCodigo}" no existe.`);
      return role.id;
    }
    throw badRequest('Debe especificar rolId o rolCodigo.');
  }

  // --- Empleados ---

  async listEmpleados(): Promise<EmpleadoSummary[]> {
    const rows = await this.db.all<EmpleadoRow>(
      `SELECT e.id, e.rol_id, r.codigo AS rol_codigo, r.nombre AS rol_nombre,
              e.nombre, e.usuario, e.activo, e.created_at
       FROM empleados e
       INNER JOIN roles r ON r.id = e.rol_id
       ORDER BY r.id ASC, e.nombre ASC`,
    );
    return rows.map(mapEmpleado);
  }

  async findEmpleadoById(id: number): Promise<EmpleadoSummary | null> {
    const row = await this.db.get<EmpleadoRow>(
      `SELECT e.id, e.rol_id, r.codigo AS rol_codigo, r.nombre AS rol_nombre,
              e.nombre, e.usuario, e.activo, e.created_at
       FROM empleados e
       INNER JOIN roles r ON r.id = e.rol_id
       WHERE e.id = ?`,
      [id],
    );
    return row ? mapEmpleado(row) : null;
  }

  async createEmpleado(input: CreateEmpleadoRepoInput): Promise<EmpleadoSummary> {
    const rolId = await this.resolveRoleId(input.rolId, input.rolCodigo);
    const now = new Date().toISOString();
    const passwordHash = hashPassword(input.password);
    const activo = input.activo === false ? 0 : 1;

    let newId: number;
    try {
      const res = await this.db.run(
        `INSERT INTO empleados (rol_id, nombre, usuario, password_hash, activo, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [rolId, input.nombre.trim(), input.usuario.trim().toLowerCase(), passwordHash, activo, now],
      );
      newId = Number(res.lastInsertRowid);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw conflict('Ya existe un empleado con ese usuario.');
      }
      throw err;
    }

    const created = await this.findEmpleadoById(newId);
    if (!created) throw new Error('No se pudo recuperar el empleado recién creado.');
    return created;
  }

  async updateEmpleado(id: number, input: UpdateEmpleadoRepoInput): Promise<EmpleadoSummary> {
    const existing = await this.findEmpleadoById(id);
    if (!existing) {
      throw notFound('Empleado no encontrado.');
    }

    const sets: string[] = [];
    const params: SqlValue[] = [];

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
      params.push(await this.resolveRoleId(input.rolId, input.rolCodigo));
    }
    if (input.activo !== undefined) {
      sets.push('activo = ?');
      params.push(input.activo ? 1 : 0);
    }

    if (sets.length === 0) {
      return existing;
    }

    params.push(id);
    await this.db.run(`UPDATE empleados SET ${sets.join(', ')} WHERE id = ?`, params);

    const updated = await this.findEmpleadoById(id);
    if (!updated) throw notFound('Empleado no encontrado.');
    return updated;
  }

  // --- Clientes ---

  async listClientes(includeContact: boolean): Promise<ClienteRecord[]> {
    const rows = await this.db.all<ClienteRow>(
      `SELECT id, nombre, documento, telefono, email, created_at
       FROM clientes
       ORDER BY nombre ASC`,
    );
    return rows.map((row) => mapCliente(row, includeContact));
  }

  async findClienteById(id: number, includeContact: boolean): Promise<ClienteRecord | null> {
    const row = await this.db.get<ClienteRow>(
      `SELECT id, nombre, documento, telefono, email, created_at
       FROM clientes WHERE id = ?`,
      [id],
    );
    return row ? mapCliente(row, includeContact) : null;
  }

  async createCliente(input: CreateClienteRepoInput): Promise<ClienteRecord> {
    const now = new Date().toISOString();
    const res = await this.db.run(
      `INSERT INTO clientes (nombre, documento, telefono, email, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [
        input.nombre.trim(),
        input.documento ?? null,
        input.telefono ?? null,
        input.email ?? null,
        now,
      ],
    );

    const created = await this.findClienteById(Number(res.lastInsertRowid), true);
    if (!created) throw new Error('No se pudo recuperar el cliente recién creado.');
    return created;
  }

  // --- Proyectos ---

  async listProyectos(): Promise<ProyectoRecord[]> {
    const rows = await this.db.all<ProyectoRow>(
      `SELECT p.id, p.cliente_id, c.nombre AS cliente_nombre, p.nombre,
              p.descripcion, p.created_at
       FROM proyectos p
       INNER JOIN clientes c ON c.id = p.cliente_id
       ORDER BY p.created_at DESC, p.id DESC`,
    );
    return rows.map(mapProyecto);
  }

  async findProyectoById(id: number): Promise<ProyectoRecord | null> {
    const row = await this.db.get<ProyectoRow>(
      `SELECT p.id, p.cliente_id, c.nombre AS cliente_nombre, p.nombre,
              p.descripcion, p.created_at
       FROM proyectos p
       INNER JOIN clientes c ON c.id = p.cliente_id
       WHERE p.id = ?`,
      [id],
    );
    return row ? mapProyecto(row) : null;
  }

  async createProyecto(input: CreateProyectoRepoInput): Promise<ProyectoRecord> {
    const cliente = await this.findClienteById(input.clienteId, false);
    if (!cliente) {
      throw badRequest('El cliente especificado no existe.');
    }

    const now = new Date().toISOString();
    const res = await this.db.run(
      `INSERT INTO proyectos (cliente_id, nombre, descripcion, created_at)
       VALUES (?, ?, ?, ?)`,
      [input.clienteId, input.nombre.trim(), input.descripcion ?? null, now],
    );

    const created = await this.findProyectoById(Number(res.lastInsertRowid));
    if (!created) throw new Error('No se pudo recuperar el proyecto recién creado.');
    return created;
  }

  // --- Materiales ---

  async listMateriales(includeCost: boolean): Promise<MaterialRecord[]> {
    const rows = await this.db.all<MaterialRow>(
      `SELECT id, nombre, unidad, costo_unitario_actual, activo
       FROM materiales
       ORDER BY nombre ASC`,
    );
    return rows.map((row) => mapMaterial(row, includeCost));
  }

  async findMaterialById(id: number, includeCost: boolean): Promise<MaterialRecord | null> {
    const row = await this.db.get<MaterialRow>(
      `SELECT id, nombre, unidad, costo_unitario_actual, activo
       FROM materiales WHERE id = ?`,
      [id],
    );
    return row ? mapMaterial(row, includeCost) : null;
  }

  async createMaterial(input: CreateMaterialRepoInput): Promise<MaterialRecord> {
    const activo = input.activo === false ? 0 : 1;
    let newId: number;
    try {
      const res = await this.db.run(
        `INSERT INTO materiales (nombre, unidad, costo_unitario_actual, activo)
         VALUES (?, ?, ?, ?)`,
        [input.nombre.trim(), input.unidad.trim(), roundUsd(input.costoUnitarioActual), activo],
      );
      newId = Number(res.lastInsertRowid);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw conflict('Ya existe un material con ese nombre.');
      }
      throw err;
    }

    const created = await this.findMaterialById(newId, true);
    if (!created) throw new Error('No se pudo recuperar el material recién creado.');
    return created;
  }

  async updateMaterial(id: number, input: UpdateMaterialRepoInput): Promise<MaterialRecord> {
    const existing = await this.findMaterialById(id, true);
    if (!existing) {
      throw notFound('Material no encontrado.');
    }

    const sets: string[] = [];
    const params: SqlValue[] = [];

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
      await this.db.run(`UPDATE materiales SET ${sets.join(', ')} WHERE id = ?`, params);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw conflict('Ya existe otro material con ese nombre.');
      }
      throw err;
    }

    const updated = await this.findMaterialById(id, true);
    if (!updated) throw notFound('Material no encontrado.');
    return updated;
  }
}
