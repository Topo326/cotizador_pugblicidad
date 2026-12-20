import type { FastifyInstance } from 'fastify';
import { notFound } from '../errors.js';
import type { ComandaRepository } from '../repositories/ComandaRepository.js';

export function registerPublicRoutes(
  app: FastifyInstance,
  comandaRepo: ComandaRepository,
): void {
  app.get<{ Params: { codigo: string } }>(
    '/api/public/comandas/:codigo',
    async (request) => {
      const comanda = comandaRepo.getPublicComandaByCodigo(request.params.codigo);
      if (!comanda) {
        throw notFound('No se encontró una comanda con ese código.');
      }
      return comanda;
    },
  );
}
