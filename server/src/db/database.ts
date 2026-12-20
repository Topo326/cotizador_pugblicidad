import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  createClient,
  type Client,
  type InValue,
  type Row,
  type Transaction,
} from '@libsql/client';

export type SqlValue = InValue;

export interface RunResult {
  changes: number;
  lastInsertRowid: number | bigint;
}

export interface SqlExecutor {
  run(sql: string, args?: SqlValue[]): Promise<RunResult>;
  get<TRow = Record<string, unknown>>(sql: string, args?: SqlValue[]): Promise<TRow | undefined>;
  all<TRow = Record<string, unknown>>(sql: string, args?: SqlValue[]): Promise<TRow[]>;
}

export interface SqlDatabase extends SqlExecutor {
  readonly url: string;
  readonly isRemote: boolean;
  exec(sql: string): Promise<void>;
  transaction<TResult>(fn: (tx: SqlExecutor) => Promise<TResult>): Promise<TResult>;
  close(): void;
}

interface ConnectionConfig {
  url: string;
  authToken?: string;
  isRemote: boolean;
}

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = resolve(CURRENT_DIR, 'schema.sql');
const REMOTE_SCHEME_RE = /^(libsql|https?|wss?):\/\//i;

export const DEFAULT_DB_PATH = resolve(CURRENT_DIR, '..', '..', 'data', 'pugblicidad.db');

function loadSchemaSql(): string {
  return readFileSync(SCHEMA_PATH, 'utf8');
}

function ensureLocalParentDirForFileUrl(fileUrl: string): void {
  if (fileUrl.startsWith('file:///')) {
    mkdirSync(dirname(fileURLToPath(fileUrl)), { recursive: true });
    return;
  }
  const withoutScheme = fileUrl.slice('file:'.length);
  const absPath = resolve(withoutScheme);
  mkdirSync(dirname(absPath), { recursive: true });
}

function resolveConnectionConfig(explicitTarget?: string): ConnectionConfig {
  if (explicitTarget === ':memory:') {
    return { url: ':memory:', isRemote: false };
  }

  if (!explicitTarget && process.env.NODE_ENV === 'test') {
    return { url: ':memory:', isRemote: false };
  }

  if (!explicitTarget) {
    const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
    const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim();
    if (tursoUrl && tursoToken) {
      return { url: tursoUrl, authToken: tursoToken, isRemote: true };
    }
  }

  const rawTarget = explicitTarget?.trim() || process.env.DATABASE_PATH?.trim() || DEFAULT_DB_PATH;

  if (REMOTE_SCHEME_RE.test(rawTarget)) {
    const tursoToken = process.env.TURSO_AUTH_TOKEN?.trim();
    return {
      url: rawTarget,
      authToken: tursoToken && tursoToken.length > 0 ? tursoToken : undefined,
      isRemote: true,
    };
  }

  if (rawTarget === ':memory:') {
    return { url: ':memory:', isRemote: false };
  }

  if (rawTarget.startsWith('file:')) {
    ensureLocalParentDirForFileUrl(rawTarget);
    return { url: rawTarget, isRemote: false };
  }

  const absPath = resolve(rawTarget);
  mkdirSync(dirname(absPath), { recursive: true });
  return { url: pathToFileURL(absPath).href, isRemote: false };
}

function mapRow<TRow>(columns: string[], row: Row): TRow {
  const out: Record<string, unknown> = {};
  for (let i = 0; i < columns.length; i += 1) {
    out[columns[i]!] = row[i];
  }
  return out as TRow;
}

function wrapExecutor(target: Pick<Client, 'execute'> | Pick<Transaction, 'execute'>): SqlExecutor {
  return {
    async run(sql: string, args: SqlValue[] = []): Promise<RunResult> {
      const res = await target.execute({ sql, args });
      return {
        changes: res.rowsAffected,
        lastInsertRowid: res.lastInsertRowid ?? 0,
      };
    },
    async get<TRow = Record<string, unknown>>(
      sql: string,
      args: SqlValue[] = [],
    ): Promise<TRow | undefined> {
      const res = await target.execute({ sql, args });
      if (res.rows.length === 0) return undefined;
      return mapRow<TRow>(res.columns, res.rows[0]!);
    },
    async all<TRow = Record<string, unknown>>(
      sql: string,
      args: SqlValue[] = [],
    ): Promise<TRow[]> {
      const res = await target.execute({ sql, args });
      return res.rows.map((row) => mapRow<TRow>(res.columns, row));
    },
  };
}

/**
 * Abre una base de datos Turso (libSQL remoto) si existen `TURSO_DATABASE_URL` y
 * `TURSO_AUTH_TOKEN`, `:memory:` en tests (`NODE_ENV=test` o target `':memory:'`),
 * o un archivo local en `server/data/pugblicidad.db` en desarrollo.
 * Aplica `schema.sql` de forma idempotente.
 */
export async function openDatabase(explicitTarget?: string): Promise<SqlDatabase> {
  const config = resolveConnectionConfig(explicitTarget);
  const client = createClient(
    config.authToken ? { url: config.url, authToken: config.authToken } : { url: config.url },
  );

  try {
    if (!config.isRemote) {
      await client.execute('PRAGMA foreign_keys = ON');
      if (config.url !== ':memory:') {
        try {
          await client.execute('PRAGMA journal_mode = WAL');
        } catch {
          // WAL opcional en entornos locales restringidos
        }
      }
    }

    await client.executeMultiple(loadSchemaSql());
  } catch (err) {
    client.close();
    throw err;
  }

  const baseExecutor = wrapExecutor(client);

  return {
    url: config.url,
    isRemote: config.isRemote,
    ...baseExecutor,
    async exec(sql: string): Promise<void> {
      await client.executeMultiple(sql);
    },
    async transaction<TResult>(fn: (tx: SqlExecutor) => Promise<TResult>): Promise<TResult> {
      const libsqlTx = await client.transaction('write');
      try {
        const result = await fn(wrapExecutor(libsqlTx));
        await libsqlTx.commit();
        return result;
      } catch (err) {
        try {
          await libsqlTx.rollback();
        } catch {
          // Ignorar error secundario si la transacción ya fue cerrada
        }
        throw err;
      } finally {
        libsqlTx.close();
      }
    },
    close(): void {
      client.close();
    },
  };
}
