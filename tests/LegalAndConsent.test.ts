import { describe, expect, it } from 'vitest';
import {
  COOKIE_INVENTORY,
  LEGAL_DOCUMENTS,
  LEGAL_VERSION,
} from '../src/presentation/legal/legalContent';
import {
  clearOptionalStorage,
  COOKIE_CONSENT_KEY,
  COOKIE_CONSENT_VERSION,
  hasPreferenceConsent,
  loadCookieConsent,
  saveCookieConsent,
  THEME_STORAGE_KEY,
  type SimpleStorage,
} from '../src/shared/cookieConsent';
import { parseErrorCodeParam, resolveHttpErrorSpec } from '../src/shared/httpErrors';

function createMemoryStorage(): SimpleStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('Cookie consent persistence', () => {
  it('retorna null cuando no hay consentimiento o es inválido/desactualizado', () => {
    const storage = createMemoryStorage();
    expect(loadCookieConsent(storage)).toBeNull();
    expect(hasPreferenceConsent(null)).toBe(false);

    storage.setItem(COOKIE_CONSENT_KEY, '{no-json');
    expect(loadCookieConsent(storage)).toBeNull();

    storage.setItem(
      COOKIE_CONSENT_KEY,
      JSON.stringify({
        version: 'old-version',
        updatedAt: new Date().toISOString(),
        essential: true,
        preferences: true,
        analytics: false,
        termsAccepted: true,
      }),
    );
    expect(loadCookieConsent(storage)).toBeNull();

    storage.setItem(
      COOKIE_CONSENT_KEY,
      JSON.stringify({
        version: COOKIE_CONSENT_VERSION,
        updatedAt: new Date().toISOString(),
        essential: true,
        preferences: true,
        analytics: false,
        termsAccepted: false,
      }),
    );
    expect(loadCookieConsent(storage)).toBeNull();
  });

  it('guarda preferencias, valida aceptación de términos y limpia almacenamiento opcional', () => {
    const storage = createMemoryStorage();
    storage.setItem(THEME_STORAGE_KEY, 'dark');

    const acceptedAll = saveCookieConsent(storage, {
      preferences: true,
      analytics: true,
      termsAccepted: true,
    });
    expect(acceptedAll.essential).toBe(true);
    expect(acceptedAll.version).toBe(COOKIE_CONSENT_VERSION);
    expect(hasPreferenceConsent(loadCookieConsent(storage))).toBe(true);

    const essentialOnly = saveCookieConsent(storage, {
      preferences: false,
      analytics: false,
      termsAccepted: true,
    });
    expect(essentialOnly.preferences).toBe(false);
    expect(essentialOnly.analytics).toBe(false);
    expect(hasPreferenceConsent(loadCookieConsent(storage))).toBe(false);

    clearOptionalStorage(storage);
    expect(storage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(COOKIE_CONSENT_KEY)).toBeTruthy();
  });
});

describe('Documentos legales (República Bolivariana de Venezuela)', () => {
  it('expone privacidad, terminos y cookies con referencias legales venezolanas', () => {
    expect(LEGAL_VERSION).toBeTruthy();
    expect(Object.keys(LEGAL_DOCUMENTS).sort()).toEqual(['cookies', 'privacidad', 'terminos']);

    const privacidadText = JSON.stringify(LEGAL_DOCUMENTS.privacidad);
    expect(privacidadText).toContain('CRBV');
    expect(privacidadText).toContain('Delitos Informáticos');
    expect(privacidadText).toContain('Mensajes de Datos');

    const terminosText = JSON.stringify(LEGAL_DOCUMENTS.terminos);
    expect(terminosText).toContain('Maracaibo');
    expect(terminosText).toContain('Derecho de Autor');

    const names = COOKIE_INVENTORY.map((row) => row.name);
    expect(names).toContain('pug_session');
    expect(names).toContain('pug_staff_gate');
    expect(names).toContain('pugblicidad.cookie_consent');
  });
});

describe('HTTP error mapping', () => {
  it('parsea códigos válidos entre 400 y 599', () => {
    expect(parseErrorCodeParam('400')).toBe(400);
    expect(parseErrorCodeParam('401')).toBe(401);
    expect(parseErrorCodeParam('404')).toBe(404);
    expect(parseErrorCodeParam('503')).toBe(503);
    expect(parseErrorCodeParam('200')).toBeNull();
    expect(parseErrorCodeParam('999')).toBeNull();
    expect(parseErrorCodeParam('abc')).toBeNull();
    expect(parseErrorCodeParam(null)).toBeNull();
  });

  it('mapea errores conocidos y aplica fallback seguro sin filtrar stack traces', () => {
    expect(resolveHttpErrorSpec(400).title).toContain('inválida');
    expect(resolveHttpErrorSpec(401).primaryAction).toBe('login');
    expect(resolveHttpErrorSpec(403).status).toBe(403);
    expect(resolveHttpErrorSpec(404).secondaryAction).toBe('consulta');
    expect(resolveHttpErrorSpec(429).primaryAction).toBe('retry');
    expect(resolveHttpErrorSpec(500).primaryAction).toBe('retry');
    expect(resolveHttpErrorSpec(503).status).toBe(503);
    expect(resolveHttpErrorSpec(418).title).toBe('Solicitud no procesada');
    expect(resolveHttpErrorSpec(504).title).toBe('Error del servidor');
    expect(resolveHttpErrorSpec(500, 'TypeError at server.ts:42 stack trace').message).not.toContain(
      'TypeError',
    );
    expect(resolveHttpErrorSpec(999).status).toBe(500);
  });
});
