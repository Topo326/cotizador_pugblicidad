import type { SqlDatabase } from '../db/database.js';
import type {
  AuthSessionContext,
  AuthUser,
  RoleCode,
  SesionEmpleadoRecord,
} from '../types.js';

interface EmpleadoAuthRow {
  id: number;
  rol_id: number;
  rol_codigo: RoleCode;
  rol_nombre: string;
  nombre: string;
  usuario: string;
  password_hash: string;
  es_admin: number;
  puede_crear_comandas: number;
  puede_ver_costos: number;
  activo: number;
}

interface SessionLiveRow extends Omit<EmpleadoAuthRow, 'password_hash'> {
  session_id: number;
  token_hash: string;
  login_at: string;
  expires_at: string;
}

interface SesionListRow {
  id: number;
  empleado_id: number;
  empleado_nombre: string;
  empleado_usuario: string;
  rol_nombre: string;
  rol_codigo: RoleCode;
  login_at: string;
  logout_at: string | null;
  expires_at: string;
}

export interface EmpleadoWithPassword {
  user: AuthUser;
  passwordHash: string;
}

function mapAuthUser(row: Omit<EmpleadoAuthRow, 'password_hash'>): AuthUser {
  return {
    id: row.id,
    rolId: row.rol_id,
    rolCodigo: row.rol_codigo,
    rolNombre: row.rol_nombre,
    nombre: row.nombre,
    usuario: row.usuario,
    esAdmin: row.es_admin === 1,
    puedeCrearComandas: row.puede_crear_comandas === 1,
    puedeVerCostos: row.puede_ver_costos === 1,
    activo: row.activo === 1,
  };
}

export class AuthRepository {
  constructor(private readonly db: SqlDatabase) {}

  findEmpleadoByUsuario(usuario: string): EmpleadoWithPassword | null {
    const normalized = usuario.trim().toLowerCase();
    const row = this.db
      .prepare<EmpleadoAuthRow, [string]>(
        `SELECT
           e.id,
           e.rol_id,
           r.codigo AS rol_codigo,
           r.nombre AS rol_nombre,
           e.nombre,
           e.usuario,
           e.password_hash,
           r.es_admin,
           r.puede_crear_comandas,
           r.puede_ver_costos,
           e.activo
         FROM empleados e
         INNER JOIN roles r ON r.id = e.rol_id
         WHERE LOWER(e.usuario) = ?
         LIMIT 1`,
      )
      .get(normalized);

    if (!row) return null;

    return {
      user: mapAuthUser(row),
      passwordHash: row.password_hash,
    };
  }

  createSession(
    empleadoId: number,
    tokenHash: string,
    ttlHours = 24,
  ): { id: number; loginAt: string; expiresAt: string } {
    const now = new Date();
    const expires = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);
    const loginAt = now.toISOString();
    const expiresAt = expires.toISOString();

    const result = this.db
      .prepare(
        `INSERT INTO sesiones_empleados (empleado_id, token_hash, login_at, logout_at, expires_at)
         VALUES (?, ?, ?, NULL, ?)`,
      )
      .run(empleadoId, tokenHash, loginAt, expiresAt);

    return {
      id: Number(result.lastInsertRowid),
      loginAt,
      expiresAt,
    };
  }

  findActiveSessionWithLiveRole(
    tokenHash: string,
    nowIso: string = new Date().toISOString(),
  ): AuthSessionContext | null {
    const row = this.db
      .prepare<SessionLiveRow, [string, string]>(
        `SELECT
           s.id AS session_id,
           s.token_hash,
           s.login_at,
           s.expires_at,
           e.id,
           e.rol_id,
           r.codigo AS rol_codigo,
           r.nombre AS rol_nombre,
           e.nombre,
           e.usuario,
           r.es_admin,
           r.puede_crear_comandas,
           r.puede_ver_costos,
           e.activo
         FROM sesiones_empleados s
         INNER JOIN empleados e ON e.id = s.empleado_id
         INNER JOIN roles r ON r.id = e.rol_id
         WHERE s.token_hash = ?
           AND s.logout_at IS NULL
           AND s.expires_at > ?
           AND e.activo = 1
         LIMIT 1`,
      )
      .get(tokenHash, nowIso);

    if (!row) return null;

    return {
      sessionId: row.session_id,
      tokenHash: row.token_hash,
      loginAt: row.login_at,
      expiresAt: row.expires_at,
      user: mapAuthUser(row),
    };
  }

  revokeSession(tokenHash: string): boolean {
    const nowIso = new Date().toISOString();
    const result = this.db
      .prepare(
        `UPDATE sesiones_empleados
         SET logout_at = ?
         WHERE token_hash = ? AND logout_at IS NULL`,
      )
      .run(nowIso, tokenHash);

    return result.changes > 0;
  }

  listSesiones(limit = 100): SesionEmpleadoRecord[] {
    const safeLimit = Math.max(1, Math.min(500, Math.trunc(limit)));
    const nowIso = new Date().toISOString();
    const rows = this.db
      .prepare<SesionListRow, [number]>(
        `SELECT
           s.id,
           s.empleado_id,
           e.nombre AS empleado_nombre,
           e.usuario AS empleado_usuario,
           r.nombre AS rol_nombre,
           r.codigo AS rol_codigo,
           s.login_at,
           s.logout_at,
           s.expires_at
         FROM sesiones_empleados s
         INNER JOIN empleados e ON e.id = s.empleado_id
         INNER JOIN roles r ON r.id = e.rol_id
         ORDER BY s.login_at DESC, s.id DESC
         LIMIT ?`,
      )
      .all(safeLimit);

    return rows.map((row) => ({
      id: row.id,
      empleadoId: row.empleado_id,
      empleadoNombre: row.empleado_nombre,
      empleadoUsuario: row.empleado_usuario,
      rolNombre: row.rol_nombre,
      rolCodigo: row.rol_codigo,
      loginAt: row.login_at,
      logoutAt: row.logout_at,
      expiresAt: row.expires_at,
      activa: row.logout_at === null && row.expires_at > nowIso,
    }));
  }
}
