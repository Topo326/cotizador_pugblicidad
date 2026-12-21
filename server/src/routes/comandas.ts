import type { FastifyInstance } from 'fastify';
import { badRequest } from '../errors.js';
import type { AuthGuards } from '../middleware/auth.js';
import type {
  ComandaRepository,
  CreateAdjuntoRepoInput,
  CreateComandaEtapaRepoInput,
  CreateComandaMaterialRepoInput,
  CreateComandaProductItemRepoInput,
} from '../repositories/ComandaRepository.js';
import type { AdjuntoTipo, ComandaEstadoGeneral, RoleCode } from '../types.js';
import {
  asRecord,
  optionalEnum,
  optionalNumber,
  optionalPositiveInt,
  optionalString,
  parsePositiveIntParam,
  requireBoolean,
  requireEnum,
  requireNumber,
  requirePositiveInt,
  requireSafeHttpUrl,
  requireString,
} from '../utils/validation.js';

const ESTADOS_COMANDA: readonly ComandaEstadoGeneral[] = [
  'pendiente',
  'en_proceso',
  'completada',
  'entregada',
];

const ADJUNTO_TIPOS: readonly AdjuntoTipo[] = ['diseno', 'referencia', 'comprobante'];

const ROLE_CODES: readonly RoleCode[] = [
  'administrador',
  'atencion_cliente',
  'disenador',
  'plotter',
  'corte_laser',
  'dtf',
  'fabricador',
  'armador',
  'ayudante_auxiliar',
  'instalador',
];

function parseAdjuntoInput(raw: unknown): CreateAdjuntoRepoInput {
  const obj = asRecord(raw, 'adjunto');
  return {
    nombreArchivo: requireString(obj, 'nombreArchivo', { maxLength: 200 }),
    urlExterna: requireSafeHttpUrl(obj, 'urlExterna'),
    tipo: requireEnum(obj.tipo, ADJUNTO_TIPOS, 'tipo'),
  };
}

export function registerComandaRoutes(
  app: FastifyInstance,
  comandaRepo: ComandaRepository,
  guards: AuthGuards,
): void {
  app.get('/api/comandas', { preHandler: guards.requireAuth }, async (request) => {
    return await comandaRepo.listComandas(request.authUser!);
  });

  app.get<{ Params: { id: string } }>(
    '/api/comandas/:id',
    { preHandler: guards.requireAuth },
    async (request) => {
      const id = parsePositiveIntParam(request.params.id, 'id');
      return await comandaRepo.getComandaDetail(id, request.authUser!);
    },
  );

  app.post(
    '/api/comandas',
    { preHandler: guards.requireRoles('administrador', 'atencion_cliente') },
    async (request, reply) => {
      const body = asRecord(request.body);
      const proyectoId = requirePositiveInt(body, 'proyectoId');
      const clienteId = optionalPositiveInt(body, 'clienteId');

      let items: CreateComandaProductItemRepoInput[] | undefined;
      if (body.items !== undefined) {
        if (!Array.isArray(body.items)) {
          throw badRequest('El campo "items" debe ser un arreglo.');
        }
        items = body.items.map((rawItem, idx) => {
          const obj = asRecord(rawItem, `items[${idx}]`);
          return {
            producto: requireString(obj, 'producto'),
            medida: optionalString(obj, 'medida'),
            cantidad: optionalPositiveInt(obj, 'cantidad') ?? 1,
            especificaciones: optionalString(obj, 'especificaciones'),
          };
        });
      }

      let etapas: CreateComandaEtapaRepoInput[] | undefined;
      if (body.etapas !== undefined) {
        if (!Array.isArray(body.etapas)) {
          throw badRequest('El campo "etapas" debe ser un arreglo.');
        }
        etapas = body.etapas.map((rawEtapa, idx) => {
          const obj = asRecord(rawEtapa, `etapas[${idx}]`);
          let checklist: string[] | undefined;
          if (obj.checklist !== undefined) {
            if (!Array.isArray(obj.checklist)) {
              throw badRequest(`El campo "etapas[${idx}].checklist" debe ser un arreglo de textos.`);
            }
            checklist = obj.checklist.map((c, cIdx) => {
              if (typeof c === 'string') return c;
              if (c && typeof c === 'object' && typeof (c as { descripcion?: unknown }).descripcion === 'string') {
                return (c as { descripcion: string }).descripcion;
              }
              throw badRequest(`Elemento inválido en etapas[${idx}].checklist[${cIdx}].`);
            });
          }
          return {
            rolId: optionalPositiveInt(obj, 'rolId'),
            rolCodigo: optionalEnum(obj, 'rolCodigo', ROLE_CODES),
            nombreEtapa: requireString(obj, 'nombreEtapa'),
            orden: optionalPositiveInt(obj, 'orden'),
            checklist,
          };
        });
      }

      let materiales: CreateComandaMaterialRepoInput[] | undefined;
      if (body.materiales !== undefined) {
        if (!Array.isArray(body.materiales)) {
          throw badRequest('El campo "materiales" debe ser un arreglo.');
        }
        materiales = body.materiales.map((rawMat, idx) => {
          const obj = asRecord(rawMat, `materiales[${idx}]`);
          return {
            materialId: requirePositiveInt(obj, 'materialId'),
            cantidad: requireNumber(obj, 'cantidad', { positive: true }),
          };
        });
      }

      let adjuntos: CreateAdjuntoRepoInput[] | undefined;
      if (body.adjuntos !== undefined) {
        if (!Array.isArray(body.adjuntos)) {
          throw badRequest('El campo "adjuntos" debe ser un arreglo.');
        }
        adjuntos = body.adjuntos.map((rawAdj) => parseAdjuntoInput(rawAdj));
      }

      const created = await comandaRepo.createComanda(
        {
          proyectoId,
          clienteId,
          notasInternas: optionalString(body, 'notasInternas', { maxLength: 2000 }),
          especificacion3dJson: optionalString(body, 'especificacion3dJson', { maxLength: 50_000 }),
          margenPct: optionalNumber(body, 'margenPct', { min: 0, max: 1000 }),
          precioVentaUsd: optionalNumber(body, 'precioVentaUsd', { min: 0, max: 1_000_000 }),
          items,
          etapas,
          materiales,
          adjuntos,
        },
        request.authUser!,
      );

      return reply.code(201).send(created);
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/api/comandas/:id/estado',
    { preHandler: guards.requireAdmin },
    async (request) => {
      const comandaId = parsePositiveIntParam(request.params.id, 'id');
      const body = asRecord(request.body);
      const estadoGeneral = requireEnum(body.estadoGeneral, ESTADOS_COMANDA, 'estadoGeneral');
      return await comandaRepo.updateComandaEstado(comandaId, estadoGeneral, request.authUser!);
    },
  );

  app.patch<{ Params: { id: string; checkId: string } }>(
    '/api/comandas/:id/checklist/:checkId',
    { preHandler: guards.requireAuth },
    async (request) => {
      const comandaId = parsePositiveIntParam(request.params.id, 'id');
      const checkId = parsePositiveIntParam(request.params.checkId, 'checkId');
      const body = asRecord(request.body);
      const completado = requireBoolean(body, 'completado');
      return await comandaRepo.toggleChecklistItem(comandaId, checkId, completado, request.authUser!);
    },
  );

  app.patch<{ Params: { id: string } }>(
    '/api/comandas/:id/modelo3d',
    { preHandler: guards.requireAdmin },
    async (request) => {
      const comandaId = parsePositiveIntParam(request.params.id, 'id');
      const body = asRecord(request.body);
      const raw = requireString(body, 'especificacion3dJson', { maxLength: 50_000 });
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw badRequest('El modelo 3D debe ser un JSON v\u00e1lido.');
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw badRequest('El modelo 3D debe ser un objeto JSON.');
      }
      return await comandaRepo.setEspecificacion3d(comandaId, raw, request.authUser!);
    },
  );

  app.post<{ Params: { id: string; etapaId: string } }>(
    '/api/comandas/:id/etapas/:etapaId/devolver',
    { preHandler: guards.requireAdmin },
    async (request) => {
      const comandaId = parsePositiveIntParam(request.params.id, 'id');
      const etapaId = parsePositiveIntParam(request.params.etapaId, 'etapaId');
      const body = request.body ? asRecord(request.body) : {};
      const motivo = optionalString(body, 'motivo', { maxLength: 500 });
      return await comandaRepo.reopenEtapa(comandaId, etapaId, request.authUser!, motivo);
    },
  );

  app.post<{ Params: { id: string } }>(
    '/api/comandas/:id/adjuntos',
    { preHandler: guards.requireAuth },
    async (request, reply) => {
      const comandaId = parsePositiveIntParam(request.params.id, 'id');
      const adjunto = parseAdjuntoInput(request.body);
      const created = await comandaRepo.addAdjunto(comandaId, adjunto, request.authUser!);
      return reply.code(201).send(created);
    },
  );
}
