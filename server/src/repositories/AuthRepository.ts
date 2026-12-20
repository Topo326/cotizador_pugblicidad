import { randomUUID } from 'node:crypto';
import type { SqlDatabase } from '../db/database.js';
import type { AuthSessionContext, AuthUser, RoleCode } from '../types.js';

interface WorkerAuthRow {
  id: string;
  nombre: string;
  usuario: string;
  email: string;
  password_hash: string;
  rol_id: string;
  rol_codigo: RoleCode;
  rol_nombre: string;
  es_admin: number;
  puede_crear_comandas: number;
  puede_ver_costos: number;
  activo: number;
}

interface SessionLiveRow extends Omit<WorkerAuthRow, 'password_hash'> {
  session_id: string;
  token_hash: string;
  expira_en: string;
}

export interface TrabajadorWithPassword {
  user: AuthUser;
  passwordHash: string;
}

function mapAuthUser(row: Omit<WorkerAuthRow, 'password_hash'>): AuthUser {
  return {
    id: row.id,
    nombre: row.nombre,
    usuario: row.usuario,
    email: row.email,
    rolId: row.rol_id,
    rolCodigo: row.rol_codigo,
    rolNombre: row.rol_nombre,
    esAdmin: row.es_admin === 1,
    puedeCrearComandas: row.puede_crear_comandas === 1,
    puedeVerCostos: row.puede_ver_costos === 1,
    activo: row.activo === 1,
  };
}

export class AuthRepository {
  constructor(private readonly db: SqlDatabase) {}

  findTrabajadorByUsuario(usuario: string): TrabajadorWithPassword | null {
    const normalized = usuario.trim().toLowerCase();
    const row = this.db
      .prepare<WorkerAuthRow, [string]>(
        `SELECT
           t.id,
           t.nombre,
           t.usuario,
           t.email,
           t.password_hash,
           t.rol_id,
           r.codigo AS rol_codigo,
           r.nombre AS rol_nombre,
           r.es_admin,
           r.puede_crear_comandas,
           r.puede_ver_costos,
           t.activo
         FROM trabajadores t
         INNER JOIN roles r ON r.id = t.rol_id
         WHERE LOWER(t.usuario) = ?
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
    trabajadorId: string,
    tokenHash: string,
    ttlHours = 24,
  ): { id: string; expiresAt: string } {
    const now = new Date();
    const expires = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);
    const id = randomUUID();
    const creadoEn = now.toISOString();
    const expiraEn = expires.toISOString();

    this.db
      .prepare(
        `INSERT INTO sesiones (id, token_hash, trabajador_id, expira_en, revocada_en, creado_en)
         VALUES (?, ?, ?, ?, NULL, ?)`,
      )
      .run(id, tokenHash, trabajadorId, expiraEn, creadoEn);

    return { id, expiresAt: expiraEn };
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
           s.expira_en,
           t.id,
           t.nombre,
           t.usuario,
           t.email,
           t.rol_id,
           r.codigo AS rol_codigo,
           r.nombre AS rol_nombre,
           r.es_admin,
           r.puede_crear_comandas,
           r.puede_ver_costos,
           t.activo
         FROM sesiones s
         INNER JOIN trabajadores t ON t.id = s.trabajador_id
         INNER JOIN roles r ON r.id = t.rol_id
         WHERE s.token_hash = ?
           AND s.revocada_en IS NULL
           AND s.expira_en > ?
           AND t.activo = 1
         LIMIT 1`,
      )
      .get(tokenHash, nowIso);

    if (!row) return null;

    return {
      sessionId: row.session_id,
      tokenHash: row.token_hash,
      expiresAt: row.expira_en,
      user: mapAuthUser(row),
    };
  }

  revokeSession(tokenHash: string): boolean {
    const nowIso = new Date().toISOString();
    const result = this.db
      .prepare(
        `UPDATE sesiones
         SET revocada_en = ?
         WHERE token_hash = ? AND revocada_en IS NULL`,
      )
      .run(nowIso, tokenHash);

    return result.changes > 0;
  }
}
