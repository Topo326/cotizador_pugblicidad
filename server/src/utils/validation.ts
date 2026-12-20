import { badRequest } from '../errors.js';

const CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;
const USUARIO_RE = /^[a-zA-Z0-9._-]{3,40}$/;
const CODIGO_COMANDA_RE = /^[A-Z0-9-]{4,32}$/;

const DEFAULT_MAX_SHORT_TEXT = 500;
const DEFAULT_MAX_LONG_TEXT = 2000;
const MAX_URL_LENGTH = 2048;

export function hasControlChars(value: string): boolean {
  return CONTROL_CHARS_RE.test(value);
}

export function assertNoControlChars(value: string, label: string): void {
  if (hasControlChars(value)) {
    throw badRequest(`El campo "${label}" contiene caracteres de control no permitidos.`);
  }
}

export function asRecord(body: unknown, label = 'cuerpo'): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest(`El ${label} debe ser un objeto JSON válido.`);
  }
  return body as Record<string, unknown>;
}

export function parsePositiveIntParam(raw: string, label = 'id'): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw badRequest(`El parámetro "${label}" debe ser un entero positivo.`);
  }
  const value = Number.parseInt(trimmed, 10);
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
  options?: { label?: string; maxLength?: number; minLength?: number },
): string {
  const label = options?.label ?? key;
  const maxLength = options?.maxLength ?? DEFAULT_MAX_SHORT_TEXT;
  const val = obj[key];
  if (typeof val !== 'string') {
    throw badRequest(`El campo "${label}" es obligatorio.`);
  }
  assertNoControlChars(val, label);
  const trimmed = val.trim();
  if (trimmed.length === 0) {
    throw badRequest(`El campo "${label}" es obligatorio.`);
  }
  if (options?.minLength !== undefined && trimmed.length < options.minLength) {
    throw badRequest(`El campo "${label}" debe tener al menos ${options.minLength} caracteres.`);
  }
  if (trimmed.length > maxLength) {
    throw badRequest(`El campo "${label}" excede el máximo de ${maxLength} caracteres.`);
  }
  return trimmed;
}

export function optionalString(
  obj: Record<string, unknown>,
  key: string,
  options?: { maxLength?: number },
): string | null | undefined {
  if (!(key in obj) || obj[key] === undefined) return undefined;
  const maxLength = options?.maxLength ?? DEFAULT_MAX_LONG_TEXT;
  const val = obj[key];
  if (val === null) return null;
  if (typeof val !== 'string') {
    throw badRequest(`El campo "${key}" debe ser texto o null.`);
  }
  assertNoControlChars(val, key);
  const trimmed = val.trim();
  if (trimmed.length > maxLength) {
    throw badRequest(`El campo "${key}" excede el máximo de ${maxLength} caracteres.`);
  }
  return trimmed.length > 0 ? trimmed : null;
}

export function validateUsuario(raw: unknown, label = 'usuario'): string {
  if (typeof raw !== 'string') {
    throw badRequest(`El campo "${label}" es obligatorio.`);
  }
  assertNoControlChars(raw, label);
  const trimmed = raw.trim();
  if (!USUARIO_RE.test(trimmed)) {
    throw badRequest(
      `El campo "${label}" solo puede contener letras, números, ".", "_" o "-" (3 a 40 caracteres).`,
    );
  }
  return trimmed.toLowerCase();
}

export function validateCodigoComanda(raw: unknown, label = 'codigo'): string {
  if (typeof raw !== 'string') {
    throw badRequest(`El parámetro "${label}" es inválido.`);
  }
  assertNoControlChars(raw, label);
  const normalized = raw.trim().toUpperCase();
  if (!CODIGO_COMANDA_RE.test(normalized)) {
    throw badRequest(`El código de comanda no tiene un formato válido.`);
  }
  return normalized;
}

export function requireNumber(
  obj: Record<string, unknown>,
  key: string,
  options?: { min?: number; max?: number; positive?: boolean },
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
  if (options?.max !== undefined && val > options.max) {
    throw badRequest(`El campo "${key}" no puede ser mayor que ${options.max}.`);
  }
  return val;
}

export function optionalNumber(
  obj: Record<string, unknown>,
  key: string,
  options?: { min?: number; max?: number; positive?: boolean },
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
  assertNoControlChars(rawUrl, 'urlExterna');
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_URL_LENGTH) {
    throw badRequest('La URL del adjunto no es válida o excede el tamaño permitido.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw badRequest('La URL del adjunto no es válida.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw badRequest('La URL del adjunto debe iniciar con https:// o http://.');
  }
  return parsed.toString();
}

export function requireSafeHttpUrl(
  obj: Record<string, unknown>,
  key: string,
): string {
  const raw = requireString(obj, key, { maxLength: MAX_URL_LENGTH });
  return validateHttpUrl(raw);
}

export function sanitizePlainQueryText(raw: unknown, maxLength = 300): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  const message = err instanceof Error ? err.message : '';
  if (code === 'SQLITE_CONSTRAINT_UNIQUE' || code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
    return true;
  }
  if (code === 'SQLITE_CONSTRAINT' && /UNIQUE constraint failed|PRIMARY KEY/i.test(message)) {
    return true;
  }
  return /UNIQUE constraint failed/i.test(message);
}
