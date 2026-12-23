import type { FastifyInstance } from 'fastify';
import { notFound } from '../errors.js';
import { sendRateLimitExceeded, type AppRateLimiters } from '../middleware/rateLimit.js';
import type { ComandaRepository } from '../repositories/ComandaRepository.js';
import { sanitizePlainQueryText, validateCodigoComanda } from '../utils/validation.js';

export function registerPublicRoutes(
  app: FastifyInstance,
  comandaRepo: ComandaRepository,
  rateLimiters: AppRateLimiters,
): void {
  app.get<{ Params: { codigo: string } }>(
    '/api/public/comandas/:codigo',
    async (request, reply) => {
      reply.header('Cache-Control', 'no-store');

      const ipKey = `pub:${request.ip || 'unknown'}`;
      const rate = rateLimiters.publicLookupByIp.hit(ipKey);
      if (!rate.allowed) {
        return sendRateLimitExceeded(
          reply,
          rate.retryAfterSeconds,
          'Has realizado demasiadas consultas en poco tiempo. Intenta en un minuto.',
        );
      }

      const codigo = validateCodigoComanda(request.params.codigo, 'codigo');
      const comanda = await comandaRepo.getPublicComandaByCodigo(codigo);
      if (!comanda) {
        throw notFound('No se encontró una comanda con ese código.');
      }
      return comanda;
    },
  );

  app.get<{ Querystring: { text?: string } }>(
    '/api/public/contact/whatsapp',
    async (request, reply) => {
      reply.header('Cache-Control', 'no-store');

      const rate = rateLimiters.whatsappByIp.hit(`wa:${request.ip || 'unknown'}`);
      if (!rate.allowed) {
        return sendRateLimitExceeded(
          reply,
          rate.retryAfterSeconds,
          'Has realizado demasiadas solicitudes de contacto. Intenta en un minuto.',
        );
      }

      const rawPhone = process.env.WHATSAPP_NUMBER ?? '584120000000';
      const digits = rawPhone.replace(/\D/g, '') || '584120000000';
      const text = sanitizePlainQueryText(request.query?.text, 300);
      const location = text
        ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
        : `https://wa.me/${digits}`;

      return reply.code(302).header('Location', location).send();
    },
  );
}
