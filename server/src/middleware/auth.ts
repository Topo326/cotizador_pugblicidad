import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { forbidden, unauthorized } from '../errors.js';
import type { AuthRepository } from '../repositories/AuthRepository.js';
import type { AuthSessionContext, AuthUser, RoleCode } from '../types.js';

declare module 'fastify' {
  interface FastifyRequest {
    authSession: AuthSessionContext | null;
    authUser: AuthUser | null;
  }
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function extractBearerToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match || !match[1]) return null;
  return match[1].trim();
}

export interface AuthGuards {
  attachSession(request: FastifyRequest, reply: FastifyReply): Promise<void>;
  requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void>;
  requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void>;
  requireRoles(
    ...codigos: RoleCode[]
  ): (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  requirePermission(
    predicate: (user: AuthUser) => boolean,
    message?: string,
  ): (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
}

/**
 * Crea guards de autenticación y RBAC que consultan la sesión y el rol
 * EN VIVO desde la base de datos en cada petición protegida.
 */
export function createAuthGuards(authRepo: AuthRepository): AuthGuards {
  const attachSession = async (request: FastifyRequest, _reply: FastifyReply): Promise<void> => {
    request.authSession = null;
    request.authUser = null;

    const token = extractBearerToken(request);
    if (!token) return;

    const tokenHash = hashSessionToken(token);
    const session = authRepo.findActiveSessionWithLiveRole(tokenHash);
    if (session) {
      request.authSession = session;
      request.authUser = session.user;
    }
  };

  const requireAuth = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    await attachSession(request, reply);
    if (!request.authUser || !request.authSession) {
      throw unauthorized('Sesión requerida, expirada o revocada.');
    }
  };

  const requireAdmin = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    await requireAuth(request, reply);
    if (!request.authUser?.esAdmin) {
      throw forbidden('Esta acción requiere permisos de administrador.');
    }
  };

  const requireRoles = (...codigos: RoleCode[]) => {
    return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
      await requireAuth(request, reply);
      if (!request.authUser || !codigos.includes(request.authUser.rolCodigo)) {
        throw forbidden(`Acceso restringido a los roles: ${codigos.join(', ')}.`);
      }
    };
  };

  const requirePermission = (
    predicate: (user: AuthUser) => boolean,
    message = 'No tienes permisos suficientes para esta operación.',
  ) => {
    return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
      await requireAuth(request, reply);
      if (!request.authUser || !predicate(request.authUser)) {
        throw forbidden(message);
      }
    };
  };

  return {
    attachSession,
    requireAuth,
    requireAdmin,
    requireRoles,
    requirePermission,
  };
}
