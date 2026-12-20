import type { FastifyInstance } from 'fastify';
import type { AuthGuards } from '../middleware/auth.js';
import type { MetricsRepository } from '../repositories/MetricsRepository.js';

export function registerMetricsRoutes(
  app: FastifyInstance,
  metricsRepo: MetricsRepository,
  guards: AuthGuards,
): void {
  app.get('/api/metricas/avance', { preHandler: guards.requireAdmin }, async () => {
    return await metricsRepo.getProgressMetrics();
  });
}
