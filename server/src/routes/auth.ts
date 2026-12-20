import type { FastifyInstance } from 'fastify';
import { verifyPassword } from '../db/password.js';
import { AppError, unauthorized } from '../errors.js';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  extractSessionToken,
  generateSessionToken,
  hashSessionToken,
  SESSION_TTL_SECONDS,
  type AuthGuards,
} from '../middleware/auth.js';
import { sendRateLimitExceeded, type AppRateLimiters } from '../middleware/rateLimit.js';
import type { AuthRepository } from '../repositories/AuthRepository.js';
import { asRecord, requireString, validateUsuario } from '../utils/validation.js';

export function registerAuthRoutes(
  app: FastifyInstance,
  authRepo: AuthRepository,
  guards: AuthGuards,
  rateLimiters: AppRateLimiters,
): void {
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

    const record = authRepo.findEmpleadoByUsuario(usuario);
    if (!record || !record.user.activo || !verifyPassword(password, record.passwordHash)) {
      rateLimiters.loginByIp.hit(ipKey);
      rateLimiters.loginByUser.hit(userKey);
      throw unauthorized('Credenciales inválidas o usuario inactivo.');
    }

    rateLimiters.loginByUser.reset(userKey);

    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const session = authRepo.createSession(record.user.id, tokenHash, SESSION_TTL_SECONDS / 3600);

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
      authRepo.revokeSession(hashSessionToken(token));
    }
    reply.header('Set-Cookie', buildClearSessionCookieHeader());
    return reply.code(200).send({ ok: true });
  });

  app.get('/api/auth/me', { preHandler: guards.requireAuth }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return { user: request.authUser! };
  });
}
