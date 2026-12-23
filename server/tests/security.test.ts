import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { escapeHtml, safeExternalUrl } from '../../src/shared/format.js';
import { buildApp, resetRateLimits } from '../src/app.js';
import { openDatabase, type SqlDatabase } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';
import { maskClientName } from '../src/repositories/ComandaRepository.js';
import type { AuthUser, ComandaDetail, PublicComandaView } from '../src/types.js';

interface LoginBody {
  token: string;
  user: AuthUser;
}

describe('AppSec Security Suite — Agencia Pugblicidad', () => {
  let db: SqlDatabase;
  let app: FastifyInstance;

  beforeEach(async () => {
    db = await openDatabase(':memory:');
    await seedDatabase(db);
    app = buildApp(db, {
      allowedOrigins: ['https://pugblicidad.example.com', 'http://localhost:5173'],
    });
    await app.ready();
  });

  afterEach(async () => {
    resetRateLimits(app);
    await app.close();
    db.close();
  });

  it('1. SQL Injection: payloads maliciosos son rechazados sin dañar la base de datos', async () => {
    const payloads = ["' OR '1'='1", "admin'--", "'; DROP TABLE comandas;--"];

    for (const payload of payloads) {
      const loginRes = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { usuario: payload, password: 'anyPassword123' },
      });
      expect([400, 401]).toContain(loginRes.statusCode);

      const pubRes = await app.inject({
        method: 'GET',
        url: `/api/public/comandas/${encodeURIComponent(payload)}`,
      });
      expect([400, 404]).toContain(pubRes.statusCode);
    }

    // Confirmar que las tablas siguen intactas y PUG-9X4K2M sigue accesible
    const countRow = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM comandas');
    expect(Number(countRow?.count)).toBe(5);

    const validPub = await app.inject({
      method: 'GET',
      url: '/api/public/comandas/PUG-9X4K2M',
    });
    expect(validPub.statusCode).toBe(200);
  });

  it('2. XSS y URL injection: escapa HTML, rechaza javascript:/data: y guarda texto plano seguro', async () => {
    // Validación de helpers de frontend
    const escaped = escapeHtml(`<script>alert("xss")</script> 'test' \`tick\` &`);
    expect(escaped).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &#39;test&#39; &#96;tick&#96; &amp;',
    );
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeExternalUrl('https://drive.google.com/file/d/abc/view')).toBe(
      'https://drive.google.com/file/d/abc/view',
    );

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { usuario: 'admin', password: 'Admin123!' },
    });
    expect(loginRes.statusCode).toBe(200);
    const { token } = loginRes.json<LoginBody>();
    const authHeader = { authorization: `Bearer ${token}` };

    // Crear cliente con payload XSS se almacena literal como texto plano
    const xssName = '<script>alert(1)</script>';
    const xssImg = '<img src=x onerror=alert(1)>';
    const clientRes = await app.inject({
      method: 'POST',
      url: '/api/clientes',
      headers: authHeader,
      payload: { nombre: xssName },
    });
    expect(clientRes.statusCode).toBe(201);
    expect(clientRes.json<{ nombre: string }>().nombre).toBe(xssName);

    // Crear comanda con nota XSS funciona como texto plano
    const cmdRes = await app.inject({
      method: 'POST',
      url: '/api/comandas',
      headers: authHeader,
      payload: {
        proyectoId: 1,
        notasInternas: xssImg,
        items: [{ producto: 'Letrero prueba', cantidad: 1 }],
      },
    });
    expect(cmdRes.statusCode).toBe(201);
    const created = cmdRes.json<ComandaDetail>();
    expect(created.notasInternas).toBe(xssImg);

    // Rechazar URLs peligrosas en adjuntos
    for (const badUrl of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
    ]) {
      const badAdj = await app.inject({
        method: 'POST',
        url: `/api/comandas/${created.id}/adjuntos`,
        headers: authHeader,
        payload: {
          nombreArchivo: 'malicioso.html',
          urlExterna: badUrl,
          tipo: 'referencia',
        },
      });
      expect(badAdj.statusCode, `Debió rechazar ${badUrl}`).toBe(400);
    }
  });

  it('3. Rate Limiting (429): bloquea fuerza bruta en login y abuso en consulta pública', async () => {
    // 5 intentos fallidos de login -> 6.º devuelve 429 con Retry-After
    for (let i = 0; i < 5; i += 1) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        remoteAddress: '203.0.113.10',
        payload: { usuario: 'admin', password: 'WrongPassword!' },
      });
      expect(res.statusCode).toBe(401);
    }

    const blockedLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      remoteAddress: '203.0.113.10',
      payload: { usuario: 'admin', password: 'WrongPassword!' },
    });
    expect(blockedLogin.statusCode).toBe(429);
    expect(Number(blockedLogin.headers['retry-after'])).toBeGreaterThan(0);
    expect(blockedLogin.json<{ error: string }>().error).toBe('TOO_MANY_REQUESTS');

    // 10 consultas públicas por minuto -> 11.ª devuelve 429 con Retry-After
    for (let i = 0; i < 10; i += 1) {
      const res = await app.inject({
        method: 'GET',
        url: '/api/public/comandas/PUG-9X4K2M',
        remoteAddress: '203.0.113.20',
      });
      expect(res.statusCode).toBe(200);
    }

    const blockedPub = await app.inject({
      method: 'GET',
      url: '/api/public/comandas/PUG-9X4K2M',
      remoteAddress: '203.0.113.20',
    });
    expect(blockedPub.statusCode).toBe(429);
    expect(Number(blockedPub.headers['retry-after'])).toBeGreaterThan(0);
    expect(blockedPub.json<{ error: string }>().error).toBe('TOO_MANY_REQUESTS');
  });

  it('4. Códigos no secuenciales PUG-XXXXXX generados aleatoriamente y distintos', async () => {
    const { token } = (
      await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { usuario: 'admin', password: 'Admin123!' },
      })
    ).json<LoginBody>();

    const r1 = await app.inject({
      method: 'POST',
      url: '/api/comandas',
      headers: { authorization: `Bearer ${token}` },
      payload: { proyectoId: 1, items: [{ producto: 'A', cantidad: 1 }] },
    });
    const r2 = await app.inject({
      method: 'POST',
      url: '/api/comandas',
      headers: { authorization: `Bearer ${token}` },
      payload: { proyectoId: 1, items: [{ producto: 'B', cantidad: 1 }] },
    });

    expect(r1.statusCode).toBe(201);
    expect(r2.statusCode).toBe(201);

    const code1 = r1.json<ComandaDetail>().codigoComanda;
    const code2 = r2.json<ComandaDetail>().codigoComanda;

    const pattern = /^PUG-[A-HJ-NP-Z2-9]{6}$/;
    expect(code1).toMatch(pattern);
    expect(code2).toMatch(pattern);
    expect(code1).not.toBe(code2);
  });

  it('5. RBAC, privacidad y enmascaramiento estricto en vista pública', async () => {
    expect(maskClientName('Yeidibeth Esperanza')).toBe('Yeidibeth E***');
    expect(maskClientName('Café Central C.A.')).toBe('Café C***');
    expect(maskClientName('Yeidibeth')).toBe('Yeid***');

    // Rol operativo recibe 403 en rutas de admin
    const laserLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { usuario: 'corte_laser', password: 'Taller123!' },
    });
    const laserToken = laserLogin.json<LoginBody>().token;
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/metricas/avance',
          headers: { authorization: `Bearer ${laserToken}` },
        })
      ).statusCode,
    ).toBe(403);

    // Consulta pública PUG-9X4K2M
    const pubRes = await app.inject({
      method: 'GET',
      url: '/api/public/comandas/PUG-9X4K2M',
    });
    expect(pubRes.statusCode).toBe(200);
    expect(pubRes.headers['cache-control']).toBe('no-store');

    const body = pubRes.json<PublicComandaView & Record<string, unknown>>();
    expect(body.clienteNombre).toBe('Yeidibeth E***');

    const raw = pubRes.body;
    for (const forbidden of [
      'notasInternas',
      'costoUnitarioSnapshot',
      'telefono',
      'documento',
      'email',
      'passwordHash',
      'margenPct',
      'precioVentaUsd',
      'comprobante',
      '28.110.147',
      'yeidibeth@ejemplo.com',
      '+58 412 555 0147',
    ]) {
      expect(raw.includes(forbidden), `No debería exponer "${forbidden}"`).toBe(false);
    }
  });

  it('6. Cabeceras de seguridad, CORS estricto, cookie HttpOnly y redirect WhatsApp 302', async () => {
    // Cabeceras de seguridad globales
    const health = await app.inject({ method: 'GET', url: '/api/health' });
    expect(health.statusCode).toBe(200);
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['x-frame-options']).toBe('DENY');
    expect(health.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(health.headers['permissions-policy']).toContain('camera=()');
    expect(health.headers['content-security-policy']).toContain("default-src 'self'");
    expect(health.headers['content-security-policy']).toContain("frame-ancestors 'none'");

    // CORS: origen no permitido -> 403 en preflight OPTIONS
    const deniedPreflight = await app.inject({
      method: 'OPTIONS',
      url: '/api/health',
      headers: {
        origin: 'https://evil.example.net',
        'access-control-request-method': 'GET',
      },
    });
    expect(deniedPreflight.statusCode).toBe(403);
    expect(deniedPreflight.headers['access-control-allow-origin']).toBeUndefined();

    // CORS: origen permitido -> refleja exactamente ese origen con credentials: true
    const allowedPreflight = await app.inject({
      method: 'OPTIONS',
      url: '/api/health',
      headers: {
        origin: 'https://pugblicidad.example.com',
        'access-control-request-method': 'GET',
      },
    });
    expect(allowedPreflight.statusCode).toBe(204);
    expect(allowedPreflight.headers['access-control-allow-origin']).toBe(
      'https://pugblicidad.example.com',
    );
    expect(allowedPreflight.headers['access-control-allow-credentials']).toBe('true');

    // Login emite cookie HttpOnly + SameSite=Strict y /me funciona solo con esa cookie
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { usuario: 'admin', password: 'Admin123!' },
    });
    expect(loginRes.statusCode).toBe(200);
    const setCookieHeader = loginRes.headers['set-cookie'];
    const setCookie = Array.isArray(setCookieHeader) ? setCookieHeader[0]! : String(setCookieHeader);
    expect(setCookie).toContain('pug_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');

    const cookiePair = setCookie.split(';')[0]!;
    const meViaCookie = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: cookiePair },
    });
    expect(meViaCookie.statusCode).toBe(200);
    expect(meViaCookie.json<{ user: AuthUser }>().user.usuario).toBe('admin');

    // Logout usando solo la cookie revoca la sesión en DB
    const logoutViaCookie = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie: cookiePair },
    });
    expect(logoutViaCookie.statusCode).toBe(200);
    const meAfterLogout = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: cookiePair },
    });
    expect(meAfterLogout.statusCode).toBe(401);

    // Endpoint de WhatsApp ofuscado responde 302 hacia https://wa.me/
    const waRes = await app.inject({
      method: 'GET',
      url: '/api/public/contact/whatsapp?text=Hola%20quiero%20cotizar',
    });
    expect(waRes.statusCode).toBe(302);
    expect(waRes.headers['cache-control']).toBe('no-store');
    expect(String(waRes.headers.location)).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);
  });

  it('7. Gate de acceso de trabajadores: código válido, inválido, SQLi y rate limit 429', async () => {
    const ip = '198.51.100.77';

    // Código válido -> 200 + cookie HttpOnly SameSite=Strict
    const okRes = await app.inject({
      method: 'POST',
      url: '/api/auth/verify-access-code',
      remoteAddress: ip,
      payload: { code: 'PUG-TALLER-2026' },
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json<{ ok: boolean }>().ok).toBe(true);
    const gateCookie = String(okRes.headers['set-cookie']);
    expect(gateCookie).toContain('pug_staff_gate=1');
    expect(gateCookie).toContain('HttpOnly');
    expect(gateCookie).toContain('SameSite=Strict');

    // SQLi / código inválido -> 401/400 y consume cuota de rate limit (5 intentos)
    for (let i = 0; i < 5; i += 1) {
      const badRes = await app.inject({
        method: 'POST',
        url: '/api/auth/verify-access-code',
        remoteAddress: ip,
        payload: { code: i === 0 ? "' OR '1'='1" : `INCORRECTO-${i}` },
      });
      expect([400, 401]).toContain(badRes.statusCode);
    }

    // 6.º intento -> 429 con Retry-After
    const blocked = await app.inject({
      method: 'POST',
      url: '/api/auth/verify-access-code',
      remoteAddress: ip,
      payload: { code: 'PUG-TALLER-2026' },
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['retry-after']).toBeTruthy();
  });

  it('8. CORS rechaza wildcard "*" y nunca refleja origen con credentials', async () => {
    const wildcardApp = buildApp(db, { allowedOrigins: ['*'] });
    await wildcardApp.ready();
    try {
      const preflight = await wildcardApp.inject({
        method: 'OPTIONS',
        url: '/api/health',
        headers: {
          origin: 'https://any-attacker.example.net',
          'access-control-request-method': 'GET',
        },
      });
      expect(preflight.statusCode).toBe(403);
      expect(preflight.headers['access-control-allow-origin']).toBeUndefined();
      expect(preflight.headers['access-control-allow-credentials']).toBeUndefined();

      const actual = await wildcardApp.inject({
        method: 'GET',
        url: '/api/health',
        headers: { origin: 'https://any-attacker.example.net' },
      });
      expect(actual.headers['access-control-allow-origin']).not.toBe('*');
      expect(actual.headers['access-control-allow-origin']).toBeUndefined();
      expect(actual.headers['access-control-allow-credentials']).toBeUndefined();
    } finally {
      resetRateLimits(wildcardApp);
      await wildcardApp.close();
    }
  });

  it('9. Anti-SSRF en adjuntos: exige HTTPS y bloquea hosts locales, privados e IPs reservadas', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { usuario: 'admin', password: 'Admin123!' },
    });
    expect(loginRes.statusCode).toBe(200);
    const { token } = loginRes.json<LoginBody>();
    const authHeader = { authorization: `Bearer ${token}` };

    const cmdRes = await app.inject({
      method: 'POST',
      url: '/api/comandas',
      headers: authHeader,
      payload: { proyectoId: 1, items: [{ producto: 'SSRF Test', cantidad: 1 }] },
    });
    expect(cmdRes.statusCode).toBe(201);
    const comandaId = cmdRes.json<ComandaDetail>().id;

    const blockedUrls = [
      'http://drive.google.com/file/d/abc/view',
      'https://127.0.0.1/admin',
      'https://localhost/internal',
      'https://169.254.169.254/latest/meta-data/',
      'https://192.168.1.10/panel',
      'https://10.0.0.1/secret',
      'https://[::1]/',
      'https://[::ffff:127.0.0.1]/',
      'https://user:pass@drive.google.com/file',
    ];

    for (const urlExterna of blockedUrls) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/comandas/${comandaId}/adjuntos`,
        headers: authHeader,
        payload: {
          nombreArchivo: 'test.pdf',
          urlExterna,
          tipo: 'referencia',
        },
      });
      expect(res.statusCode, `Debió rechazar ${urlExterna}`).toBe(400);
    }

    const safeRes = await app.inject({
      method: 'POST',
      url: `/api/comandas/${comandaId}/adjuntos`,
      headers: authHeader,
      payload: {
        nombreArchivo: 'arte-final.pdf',
        urlExterna: 'https://drive.google.com/file/d/safe/view',
        tipo: 'referencia',
      },
    });
    expect(safeRes.statusCode).toBe(201);
  });

  it('10. Sanitización de SVG en especificacion3dJson en POST y PATCH modelo3d', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { usuario: 'admin', password: 'Admin123!' },
    });
    expect(loginRes.statusCode).toBe(200);
    const { token } = loginRes.json<LoginBody>();
    const authHeader = { authorization: `Bearer ${token}` };

    const baseCmd = await app.inject({
      method: 'POST',
      url: '/api/comandas',
      headers: authHeader,
      payload: { proyectoId: 1, items: [{ producto: 'Letrero SVG', cantidad: 1 }] },
    });
    expect(baseCmd.statusCode).toBe(201);
    const comandaId = baseCmd.json<ComandaDetail>().id;

    const maliciousSvgs = [
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div>xss</div></foreignObject></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="10" height="10"/></svg>',
      '<!DOCTYPE svg [<!ENTITY xxe "evil">]><svg xmlns="http://www.w3.org/2000/svg"><text>&xxe;</text></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.com/x.png"/></svg>',
    ];

    for (const content of maliciousSvgs) {
      const spec = JSON.stringify({ svg: { content } });

      const postRes = await app.inject({
        method: 'POST',
        url: '/api/comandas',
        headers: authHeader,
        payload: {
          proyectoId: 1,
          especificacion3dJson: spec,
          items: [{ producto: 'SVG Malo', cantidad: 1 }],
        },
      });
      expect(postRes.statusCode, `POST debió rechazar ${content}`).toBe(400);

      const patchRes = await app.inject({
        method: 'PATCH',
        url: `/api/comandas/${comandaId}/modelo3d`,
        headers: authHeader,
        payload: { especificacion3dJson: spec },
      });
      expect(patchRes.statusCode, `PATCH debió rechazar ${content}`).toBe(400);
    }

    const cleanSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect x="2" y="2" width="96" height="46" rx="6" fill="#111111"/></svg>';
    const cleanSpec = JSON.stringify({ svg: { content: cleanSvg } });

    const okPost = await app.inject({
      method: 'POST',
      url: '/api/comandas',
      headers: authHeader,
      payload: {
        proyectoId: 1,
        especificacion3dJson: cleanSpec,
        items: [{ producto: 'SVG Limpio', cantidad: 1 }],
      },
    });
    expect(okPost.statusCode).toBe(201);

    const okPatch = await app.inject({
      method: 'PATCH',
      url: `/api/comandas/${comandaId}/modelo3d`,
      headers: authHeader,
      payload: { especificacion3dJson: cleanSpec },
    });
    expect(okPatch.statusCode).toBe(200);
  });

  it('11. bodyLimit 413, CSRF Origin 403 en mutaciones/logout y rate limit 429 en WhatsApp', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { usuario: 'admin', password: 'Admin123!' },
    });
    expect(loginRes.statusCode).toBe(200);
    const { token } = loginRes.json<LoginBody>();
    const setCookieHeader = loginRes.headers['set-cookie'];
    const setCookie = Array.isArray(setCookieHeader) ? setCookieHeader[0]! : String(setCookieHeader);
    const cookiePair = setCookie.split(';')[0]!;

    // bodyLimit > 128 KiB -> 413 PAYLOAD_TOO_LARGE
    const oversizeRes = await app.inject({
      method: 'POST',
      url: '/api/comandas',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        proyectoId: 1,
        notasInternas: 'a'.repeat(140 * 1024),
        items: [{ producto: 'Oversize', cantidad: 1 }],
      },
    });
    expect(oversizeRes.statusCode).toBe(413);
    expect(oversizeRes.json<{ error: string }>().error).toBe('PAYLOAD_TOO_LARGE');

    // CSRF Origin no permitido en POST /api/auth/logout -> 403 FORBIDDEN y sesión intacta
    const csrfLogout = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: {
        cookie: cookiePair,
        origin: 'https://evil.example.net',
      },
    });
    expect(csrfLogout.statusCode).toBe(403);
    expect(csrfLogout.json<{ error: string }>().error).toBe('FORBIDDEN');

    const stillLoggedIn = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: cookiePair },
    });
    expect(stillLoggedIn.statusCode).toBe(200);

    // Rate limit 20/min en GET /api/public/contact/whatsapp -> 21.ª devuelve 429 con Retry-After > 0
    for (let i = 0; i < 20; i += 1) {
      const waOk = await app.inject({
        method: 'GET',
        url: '/api/public/contact/whatsapp',
        remoteAddress: '203.0.113.88',
      });
      expect(waOk.statusCode).toBe(302);
    }

    const waBlocked = await app.inject({
      method: 'GET',
      url: '/api/public/contact/whatsapp',
      remoteAddress: '203.0.113.88',
    });
    expect(waBlocked.statusCode).toBe(429);
    expect(Number(waBlocked.headers['retry-after'])).toBeGreaterThan(0);
  });
});
