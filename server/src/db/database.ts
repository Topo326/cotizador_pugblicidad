import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

export interface RunResult {
  changes: number;
  lastInsertRowid: number | bigint;
}

export interface SqlStatement<TParams extends unknown[] = unknown[], TRow = unknown> {
  run(...params: TParams): RunResult;
  get(...params: TParams): TRow | undefined;
  all(...params: TParams): TRow[];
}

export interface SqlDatabase {
  exec(sql: string): void;
  prepare<TRow = unknown, TParams extends unknown[] = unknown[]>(sql: string): SqlStatement<TParams, TRow>;
  transaction<TArgs extends unknown[], TResult>(fn: (...args: TArgs) => TResult): (...args: TArgs) => TResult;
  close(): void;
}

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = resolve(CURRENT_DIR, 'schema.sql');

export const DEFAULT_DB_PATH = resolve(CURRENT_DIR, '..', '..', 'data', 'pugblicidad.sqlite');

function loadSchemaSql(): string {
  return readFileSync(SCHEMA_PATH, 'utf8');
}

/**
 * Abre una base de datos SQLite (o `:memory:`), habilita integridad referencial
 * (`PRAGMA foreign_keys = ON`), modo WAL en disco y aplica `schema.sql` de forma idempotente.
 */
export function openDatabase(dbPath: string = DEFAULT_DB_PATH): SqlDatabase {
  const isMemory = dbPath === ':memory:';
  if (!isMemory) {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const nativeDb = new Database(dbPath);
  nativeDb.pragma('foreign_keys = ON');
  if (!isMemory) {
    nativeDb.pragma('journal_mode = WAL');
  }

  const schemaSql = loadSchemaSql();
  nativeDb.exec(schemaSql);

  return {
    exec(sql: string): void {
      nativeDb.exec(sql);
    },
    prepare<TRow = unknown, TParams extends unknown[] = unknown[]>(sql: string): SqlStatement<TParams, TRow> {
      const stmt = nativeDb.prepare(sql);
      return {
        run(...params: TParams): RunResult {
          return stmt.run(...params);
        },
        get(...params: TParams): TRow | undefined {
          return stmt.get(...params) as TRow | undefined;
        },
        all(...params: TParams): TRow[] {
          return stmt.all(...params) as TRow[];
        },
      };
    },
    transaction<TArgs extends unknown[], TResult>(fn: (...args: TArgs) => TResult): (...args: TArgs) => TResult {
      return nativeDb.transaction(fn);
    },
    close(): void {
      nativeDb.close();
    },
  };
}
