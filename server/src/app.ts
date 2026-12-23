import Fastify, { type FastifyInstance } from 'fastify';
import type { SqlDatabase } from './db/database.js';
import { AppError } from './errors.js';
import { createAuthGuards } from './middleware/auth.js';
import { createAppRateLimiters, type AppRateLimiters } from './middleware/rateLimit.js';
import { AuthRepository } from './repositories/AuthRepository.js';
import { CatalogRepository } from './repositories/CatalogRepository.js';
import { ComandaRepository } from './repositories/ComandaRepository.js';
import { MetricsRepository } from './repositories/MetricsRepository.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerCatalogRoutes } from './routes/catalog.js';
import { registerComandaRoutes } from './routes/comandas.js';
import { registerMetricsRoutes } from './routes/metrics.js';
import { registerPublicRoutes } from './routes/public.js';

export interface BuildAppOptions {
  rateLimiter?: AppRateLimiters;
  allowedOrigins?: string[];
}

const DEFAULT_DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];
const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const appRateLimiterRegistry = new WeakMap<FastifyInstance, AppRateLimiters>();

export function resetRateLimits(app: FastifyInstance): void {
  appRateLimiterRegistry.get(app)?.clearAll();
}

function resolveAllowedOrigins(override?: string[]): Set<string> {
  if (override) {
    return new Set(override.map((o) => o.trim()).filter((o) => o.length > 0 && o !== '*'));
  }
  const envOrigins = process.env.ALLOWED_ORIGINS;
  if (envOrigins && envOrigins.trim().length > 0) {
    return new Set(
      envOrigins
        .split(',')
        .map((o) => o.trim())
        .filter((o) => o.length > 0 && o !== '*'),
    );
  }
  return new Set(process.env.NODE_ENV === 'production' ? [] : DEFAULT_DEV_ORIGINS);
}

export function buildApp(db: SqlDatabase, options?: BuildAppOptions): FastifyInstance {
  const app = Fastify({
    logger: false,
    trustProxy: process.env.NODE_ENV === 'production',
    bodyLimit: 128 * 1024,
  });
  const rateLimiters = options?.rateLimiter ?? createAppRateLimiters();
  const allowedOrigins = resolveAllowedOrigins(options?.allowedOrigins);

  appRateLimiterRegistry.set(app, rateLimiters);

  app.decorateRequest('authSession', null);
  app.decorateRequest('authUser', null);

  // CORS estricto (nunca '*', rechaza preflight OPTIONS y mutaciones de origen no permitido con 403)
  app.addHook('onRequest', async (request, reply) => {
    const origin = request.headers.origin;
    if (typeof origin !== 'string' || origin.length === 0) {
      return;
    }

    if (!allowedOrigins.has(origin)) {
      if (request.method === 'OPTIONS' || MUTATING_METHODS.has(request.method)) {
        return reply.code(403).send({
          error: 'FORBIDDEN',
          message: 'Origen CORS no permitido.',
        });
      }
      return;
    }

    reply.header('Access-Control-Allow-Origin', origin);
    reply.header('Vary', 'Origin');
    reply.header('Access-Control-Allow-Credentials', 'true');
    reply.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    reply.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');

    if (request.method === 'OPTIONS') {
      return reply.code(204).send();
    }
  });

  // Cabeceras HTTP de seguridad globales
  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    reply.header('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    if (process.env.NODE_ENV === 'production') {
      reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    return payload;
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({
        error: error.code,
        message: error.message,
      });
    }

    const statusCode =
      typeof (error as { statusCode?: unknown }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;

    if (statusCode >= 400 && statusCode < 500) {
      const code =
        statusCode === 400
          ? 'BAD_REQUEST'
          : statusCode === 401
            ? 'UNAUTHORIZED'
            : statusCode === 403
              ? 'FORBIDDEN'
              : statusCode === 404
                ? 'NOT_FOUND'
                : statusCode === 409
                  ? 'CONFLICT'
                  : statusCode === 413
                    ? 'PAYLOAD_TOO_LARGE'
                    : statusCode === 429
                      ? 'TOO_MANY_REQUESTS'
                      : 'CLIENT_ERROR';
      const safeMessage =
        process.env.NODE_ENV === 'production' && statusCode !== 400
          ? 'Petición inválida.'
          : error instanceof Error
            ? error.message
            : 'Petición inválida.';
      return reply.code(statusCode).send({
        error: code,
        message: safeMessage,
      });
    }

    // Nunca filtrar stack traces ni detalles internos de SQLite
    return reply.code(500).send({
      error: 'INTERNAL_SERVER_ERROR',
      message: 'Error interno del servidor.',
    });
  });

  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send({
      error: 'NOT_FOUND',
      message: 'Ruta no encontrada.',
    });
  });

  app.get('/api/health', async () => {
    return {
      status: 'ok',
      service: 'cotizador-pugblicidad-api',
      timestamp: new Date().toISOString(),
    };
  });

  const authRepo = new AuthRepository(db);
  const catalogRepo = new CatalogRepository(db);
  const comandaRepo = new ComandaRepository(db);
  const metricsRepo = new MetricsRepository(db);
  const guards = createAuthGuards(authRepo);

  registerAuthRoutes(app, authRepo, guards, rateLimiters);
  registerPublicRoutes(app, comandaRepo, rateLimiters);
  registerComandaRoutes(app, comandaRepo, guards);
  registerCatalogRoutes(app, catalogRepo, authRepo, guards);
  registerMetricsRoutes(app, metricsRepo, guards);

  return app;
}
