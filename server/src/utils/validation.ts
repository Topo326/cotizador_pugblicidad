import { badRequest } from '../errors.js';

export function asRecord(body: unknown, label = 'cuerpo'): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest(`El ${label} debe ser un objeto JSON válido.`);
  }
  return body as Record<string, unknown>;
}

export function parsePositiveIntParam(raw: string, label = 'id'): number {
  if (!/^\d+$/.test(raw.trim())) {
    throw badRequest(`El parámetro "${label}" debe ser un entero positivo.`);
  }
  const value = Number.parseInt(raw.trim(), 10);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw badRequest(`El parámetro "${label}" debe ser un entero positivo.`);
  }
  return value;
}

export function requirePositiveInt(
  obj: Record<string, unknown>,
  key: string,
  label?: string,
): number {
  const val = obj[key];
  if (typeof val !== 'number' || !Number.isInteger(val) || val <= 0) {
    throw badRequest(`El campo "${label ?? key}" debe ser un entero positivo.`);
  }
  return val;
}

export function optionalPositiveInt(
  obj: Record<string, unknown>,
  key: string,
): number | undefined {
  if (!(key in obj) || obj[key] === undefined) return undefined;
  return requirePositiveInt(obj, key);
}

export function requireString(
  obj: Record<string, unknown>,
  key: string,
  label?: string,
): string {
  const val = obj[key];
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw badRequest(`El campo "${label ?? key}" es obligatorio.`);
  }
  return val.trim();
}

export function optionalString(
  obj: Record<string, unknown>,
  key: string,
): string | null | undefined {
  if (!(key in obj)) return undefined;
  const val = obj[key];
  if (val === null) return null;
  if (typeof val !== 'string') {
    throw badRequest(`El campo "${key}" debe ser texto o null.`);
  }
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function requireNumber(
  obj: Record<string, unknown>,
  key: string,
  options?: { min?: number; positive?: boolean },
): number {
  const val = obj[key];
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw badRequest(`El campo "${key}" debe ser un número válido.`);
  }
  if (options?.positive && val <= 0) {
    throw badRequest(`El campo "${key}" debe ser mayor que 0.`);
  }
  if (options?.min !== undefined && val < options.min) {
    throw badRequest(`El campo "${key}" no puede ser menor que ${options.min}.`);
  }
  return val;
}

export function optionalNumber(
  obj: Record<string, unknown>,
  key: string,
  options?: { min?: number; positive?: boolean },
): number | undefined {
  if (!(key in obj) || obj[key] === undefined) return undefined;
  return requireNumber(obj, key, options);
}

export function requireBoolean(obj: Record<string, unknown>, key: string): boolean {
  const val = obj[key];
  if (typeof val !== 'boolean') {
    throw badRequest(`El campo "${key}" debe ser booleano.`);
  }
  return val;
}

export function optionalBoolean(
  obj: Record<string, unknown>,
  key: string,
): boolean | undefined {
  if (!(key in obj) || obj[key] === undefined) return undefined;
  return requireBoolean(obj, key);
}

export function requireEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  key: string,
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw badRequest(`Valor inválido para "${key}". Permitidos: ${allowed.join(', ')}.`);
  }
  return value as T;
}

export function optionalEnum<T extends string>(
  obj: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
): T | undefined {
  if (!(key in obj) || obj[key] === undefined) return undefined;
  return requireEnum(obj[key], allowed, key);
}

export function validateHttpUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw badRequest('La URL del adjunto no es válida.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw badRequest('La URL del adjunto debe iniciar con https:// o http://.');
  }
  return parsed.toString();
}

export function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return code === 'SQLITE_CONSTRAINT_UNIQUE' || code === 'SQLITE_CONSTRAINT_PRIMARYKEY';
}
