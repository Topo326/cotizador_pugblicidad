import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { verifyPassword } from '../db/password.js';
import { AppError, unauthorized } from '../errors.js';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  extractSessionToken,
  generateSessionToken,
  hashSessionToken,
  resolveCookieSameSite,
  SESSION_TTL_SECONDS,
  type AuthGuards,
} from '../middleware/auth.js';
import { sendRateLimitExceeded, type AppRateLimiters } from '../middleware/rateLimit.js';
import type { AuthRepository } from '../repositories/AuthRepository.js';
import { asRecord, requireString, validateUsuario } from '../utils/validation.js';

const STAFF_GATE_COOKIE_NAME = 'pug_staff_gate';
const STAFF_GATE_TTL_SECONDS = 30 * 60;
const DEFAULT_STAFF_ACCESS_CODE = 'PUG-TALLER-2026';

function verifyStaffCode(input: string): boolean {
  const expected = (process.env.STAFF_ACCESS_CODE?.trim() || DEFAULT_STAFF_ACCESS_CODE).toUpperCase();
  const actual = input.trim().toUpperCase();
  const expectedHash = createHash('sha256').update(expected, 'utf8').digest();
  const actualHash = createHash('sha256').update(actual, 'utf8').digest();
  return timingSafeEqual(expectedHash, actualHash);
}

function buildStaffGateCookieHeader(maxAgeSeconds = STAFF_GATE_TTL_SECONDS): string {
  const isProd = process.env.NODE_ENV === 'production';
  const sameSite = resolveCookieSameSite();
  const parts = [
    `${STAFF_GATE_COOKIE_NAME}=${maxAgeSeconds > 0 ? '1' : ''}`,
    'HttpOnly',
    `SameSite=${sameSite}`,
    'Path=/',
    `Max-Age=${Math.max(0, Math.trunc(maxAgeSeconds))}`,
  ];
  if (sameSite === 'None' || isProd) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function registerAuthRoutes(
  app: FastifyInstance,
  authRepo: AuthRepository,
  guards: AuthGuards,
  rateLimiters: AppRateLimiters,
): void {
  app.post('/api/auth/verify-access-code', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');

    const ipKey = `gate:${request.ip || 'unknown'}`;
    const ipCheck = rateLimiters.staffGateByIp.check(ipKey);
    if (!ipCheck.allowed) {
      return sendRateLimitExceeded(
        reply,
        ipCheck.retryAfterSeconds,
        'Demasiados intentos con código incorrecto. Intenta más tarde.',
      );
    }

    const body = asRecord(request.body);
    let code: string;
    try {
      code = requireString(body, 'code', { maxLength: 64 });
    } catch (err) {
      rateLimiters.staffGateByIp.hit(ipKey);
      if (err instanceof AppError) throw err;
      throw unauthorized('Código de acceso incorrecto.');
    }

    if (!verifyStaffCode(code)) {
      rateLimiters.staffGateByIp.hit(ipKey);
      throw unauthorized('Código de acceso incorrecto.');
    }

    rateLimiters.staffGateByIp.reset(ipKey);
    reply.header('Set-Cookie', buildStaffGateCookieHeader());
    return reply.code(200).send({ ok: true });
  });

  app.post('/api/auth/login', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');

    const ipKey = `ip:${request.ip || 'unknown'}`;
    const ipCheck = rateLimiters.loginByIp.check(ipKey);
    if (!ipCheck.allowed) {
      return sendRateLimitExceeded(
        reply,
        ipCheck.retryAfterSeconds,
        'Demasiados intentos fallidos de inicio de sesión. Intenta más tarde.',
      );
    }

    const body = asRecord(request.body);
    let usuario: string;
    try {
      usuario = validateUsuario(body.usuario, 'usuario');
    } catch (err) {
      // Contabilizar intentos con payloads malformados/inyecciones contra la IP
      rateLimiters.loginByIp.hit(ipKey);
      if (err instanceof AppError) throw err;
      throw unauthorized('Credenciales inválidas o usuario inactivo.');
    }

    const userKey = `user:${usuario}`;
    const userCheck = rateLimiters.loginByUser.check(userKey);
    if (!userCheck.allowed) {
      return sendRateLimitExceeded(
        reply,
        userCheck.retryAfterSeconds,
        'Cuenta temporalmente bloqueada por demasiados intentos fallidos. Intenta más tarde.',
      );
    }

    const password = requireString(body, 'password', { maxLength: 200 });

    const record = await authRepo.findEmpleadoByUsuario(usuario);
    if (!record || !record.user.activo || !verifyPassword(password, record.passwordHash)) {
      rateLimiters.loginByIp.hit(ipKey);
      rateLimiters.loginByUser.hit(userKey);
      throw unauthorized('Credenciales inválidas o usuario inactivo.');
    }

    rateLimiters.loginByUser.reset(userKey);

    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const session = await authRepo.createSession(record.user.id, tokenHash, SESSION_TTL_SECONDS / 3600);

    reply.header('Set-Cookie', buildSessionCookieHeader(token, SESSION_TTL_SECONDS));

    return reply.code(200).send({
      token,
      loginAt: session.loginAt,
      expiresAt: session.expiresAt,
      user: record.user,
    });
  });

  app.post('/api/auth/logout', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    const token = extractSessionToken(request);
    if (token) {
      await authRepo.revokeSession(hashSessionToken(token));
    }
    reply.header('Set-Cookie', buildClearSessionCookieHeader());
    return reply.code(200).send({ ok: true });
  });

  app.get('/api/auth/me', { preHandler: guards.requireAuth }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return { user: request.authUser! };
  });
}
