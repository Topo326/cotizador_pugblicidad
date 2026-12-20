import Fastify, { type FastifyInstance } from 'fastify';
import type { SqlDatabase } from './db/database.js';
import { AppError } from './errors.js';
import { createAuthGuards } from './middleware/auth.js';
import { AuthRepository } from './repositories/AuthRepository.js';
import { CatalogRepository } from './repositories/CatalogRepository.js';
import { ComandaRepository } from './repositories/ComandaRepository.js';
import { MetricsRepository } from './repositories/MetricsRepository.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerCatalogRoutes } from './routes/catalog.js';
import { registerComandaRoutes } from './routes/comandas.js';
import { registerMetricsRoutes } from './routes/metrics.js';
import { registerPublicRoutes } from './routes/public.js';

export function buildApp(db: SqlDatabase): FastifyInstance {
  const app = Fastify({ logger: false });

  app.decorateRequest('authSession', null);
  app.decorateRequest('authUser', null);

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
                  : 'CLIENT_ERROR';
      return reply.code(statusCode).send({
        error: code,
        message: error instanceof Error ? error.message : 'Petición inválida.',
      });
    }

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

  registerAuthRoutes(app, authRepo, guards);
  registerPublicRoutes(app, comandaRepo);
  registerComandaRoutes(app, comandaRepo, guards);
  registerCatalogRoutes(app, catalogRepo, authRepo, guards);
  registerMetricsRoutes(app, metricsRepo, guards);

  return app;
}
