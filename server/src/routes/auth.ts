import type { FastifyInstance } from 'fastify';
import { verifyPassword } from '../db/password.js';
import { unauthorized } from '../errors.js';
import {
  extractBearerToken,
  generateSessionToken,
  hashSessionToken,
  type AuthGuards,
} from '../middleware/auth.js';
import type { AuthRepository } from '../repositories/AuthRepository.js';
import { asRecord, requireString } from '../utils/validation.js';

export function registerAuthRoutes(
  app: FastifyInstance,
  authRepo: AuthRepository,
  guards: AuthGuards,
): void {
  app.post('/api/auth/login', async (request, reply) => {
    const body = asRecord(request.body);
    const usuario = requireString(body, 'usuario');
    const password = requireString(body, 'password');

    const record = authRepo.findEmpleadoByUsuario(usuario);
    if (!record || !record.user.activo) {
      throw unauthorized('Credenciales inválidas o usuario inactivo.');
    }

    const valid = verifyPassword(password, record.passwordHash);
    if (!valid) {
      throw unauthorized('Credenciales inválidas o usuario inactivo.');
    }

    const token = generateSessionToken();
    const tokenHash = hashSessionToken(token);
    const session = authRepo.createSession(record.user.id, tokenHash, 24);

    return reply.code(200).send({
      token,
      loginAt: session.loginAt,
      expiresAt: session.expiresAt,
      user: record.user,
    });
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const token = extractBearerToken(request);
    if (token) {
      authRepo.revokeSession(hashSessionToken(token));
    }
    return reply.code(200).send({ ok: true });
  });

  app.get('/api/auth/me', { preHandler: guards.requireAuth }, async (request) => {
    return { user: request.authUser! };
  });
}
