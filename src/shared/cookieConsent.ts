export const COOKIE_CONSENT_KEY = 'pugblicidad.cookie_consent';
export const COOKIE_CONSENT_VERSION = '2026-01';
export const THEME_STORAGE_KEY = 'pugblicidad.theme';
export const SESSION_HINT_KEY = 'pugblicidad.session_hint';

export interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CookieConsentPreferences {
  version: string;
  updatedAt: string;
  essential: true;
  preferences: boolean;
  analytics: boolean;
  termsAccepted: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Carga y valida las preferencias de cookies almacenadas.
 * Devuelve `null` si no existen, están corruptas o no coinciden con la versión vigente.
 */
export function loadCookieConsent(
  storage: SimpleStorage,
): CookieConsentPreferences | null {
  let raw: string | null;
  try {
    raw = storage.getItem(COOKIE_CONSENT_KEY);
  } catch {
    return null;
  }

  if (typeof raw !== 'string' || raw.length === 0) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isPlainObject(parsed)) {
    return null;
  }

  if (
    parsed.version !== COOKIE_CONSENT_VERSION ||
    parsed.essential !== true ||
    typeof parsed.preferences !== 'boolean' ||
    typeof parsed.analytics !== 'boolean' ||
    parsed.termsAccepted !== true ||
    typeof parsed.updatedAt !== 'string' ||
    parsed.updatedAt.length === 0
  ) {
    return null;
  }

  return {
    version: COOKIE_CONSENT_VERSION,
    updatedAt: parsed.updatedAt,
    essential: true,
    preferences: parsed.preferences,
    analytics: parsed.analytics,
    termsAccepted: true,
  };
}

/**
 * Persiste las preferencias de cookies en almacenamiento local.
 * Captura errores de cuota o acceso para no interrumpir la aplicación.
 */
export function saveCookieConsent(
  storage: SimpleStorage,
  input: { preferences: boolean; analytics: boolean; termsAccepted: boolean },
): CookieConsentPreferences {
  const record: CookieConsentPreferences = {
    version: COOKIE_CONSENT_VERSION,
    updatedAt: new Date().toISOString(),
    essential: true,
    preferences: Boolean(input.preferences),
    analytics: Boolean(input.analytics),
    termsAccepted: Boolean(input.termsAccepted),
  };

  try {
    storage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(record));
  } catch {
    // Ignorar errores de cuota o almacenamiento inaccesible.
  }

  return record;
}

/**
 * Indica si la persona usuaria aceptó términos y autorizó preferencias de interfaz.
 */
export function hasPreferenceConsent(
  consent: CookieConsentPreferences | null,
): boolean {
  return Boolean(consent && consent.termsAccepted && consent.preferences);
}

/**
 * Elimina claves opcionales de interfaz sin tocar cookies de sesión ni el registro de consentimiento.
 */
export function clearOptionalStorage(storage: SimpleStorage): void {
  try {
    storage.removeItem(THEME_STORAGE_KEY);
  } catch {
    // Ignorar errores de acceso al almacenamiento.
  }
}
