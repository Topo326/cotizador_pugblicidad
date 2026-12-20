import type { FastifyInstance } from 'fastify';
import { badRequest } from '../errors.js';
import type { AuthGuards } from '../middleware/auth.js';
import type {
  ComandaRepository,
  CreateAdjuntoRepoInput,
  CreateComandaItemRepoInput,
  CreateComandaMaterialRepoInput,
} from '../repositories/ComandaRepository.js';
import type {
  AttachmentProvider,
  AttachmentType,
  ComandaPriority,
  ComandaTipoTrabajo,
  ItemStatus,
  RoleCode,
} from '../types.js';
import {
  asRecord,
  optionalBoolean,
  optionalEnum,
  optionalNumber,
  optionalString,
  requireEnum,
  requireNumber,
  requireString,
} from '../utils/validation.js';

const TIPOS_TRABAJO: readonly ComandaTipoTrabajo[] = [
  'fachada',
  'corporeos',
  'cajaluz',
  'neon',
  'banner',
  'sticker',
  'pendon',
  'dtf',
  'plotter',
  'otro',
];

const PRIORIDADES: readonly ComandaPriority[] = ['baja', 'normal', 'alta', 'urgente'];

const ITEM_ESTADOS: readonly ItemStatus[] = ['pendiente', 'en_progreso', 'completado'];

const PROVEEDORES_ADJUNTO: readonly AttachmentProvider[] = [
  'google_drive',
  'dropbox',
  'externo',
  'otro',
];

const TIPOS_ADJUNTO: readonly AttachmentType[] = [
  'arte',
  'plano',
  'foto_sitio',
  'referencia',
  'entrega',
  'otro',
];

const ROLE_CODES: readonly RoleCode[] = [
  'administrador',
  'ayudante_auxiliar',
  'fabricador',
  'dtf',
  'disenador',
  'instalador',
  'armador',
  'plotter',
  'atencion_cliente',
];

function parseAdjuntoInput(raw: unknown): CreateAdjuntoRepoInput {
  const obj = asRecord(raw, 'adjunto');
  return {
    nombre: requireString(obj, 'nombre'),
    url: requireString(obj, 'url'),
    proveedor: optionalEnum(obj, 'proveedor', PROVEEDORES_ADJUNTO),
    tipo: optionalEnum(obj, 'tipo', TIPOS_ADJUNTO),
    visibleCliente: optionalBoolean(obj, 'visibleCliente'),
    proyectoId: optionalString(obj, 'proyectoId'),
  };
}

export function registerComandaRoutes(
  app: FastifyInstance,
  comandaRepo: ComandaRepository,
  guards: AuthGuards,
): void {
  app.get('/api/comandas', { preHandler: guards.requireAuth }, async (request) => {
    return comandaRepo.listComandas(request.authUser!);
  });

  app.get<{ Params: { id: string } }>(
    '/api/comandas/:id',
    { preHandler: guards.requireAuth },
    async (request) => {
      return comandaRepo.getComandaDetail(request.params.id, request.authUser!);
    },
  );

  app.post(
    '/api/comandas',
    { preHandler: guards.requireRoles('administrador', 'atencion_cliente') },
    async (request, reply) => {
      const body = asRecord(request.body);
      const proyectoId = requireString(body, 'proyectoId');
      const clienteId = optionalString(body, 'clienteId') ?? undefined;
      const titulo = requireString(body, 'titulo');
      const tipoTrabajo = requireEnum(body.tipoTrabajo, TIPOS_TRABAJO, 'tipoTrabajo');
      const prioridad = optionalEnum(body, 'prioridad', PRIORIDADES);

      let items: CreateComandaItemRepoInput[] | undefined;
      if (body.items !== undefined) {
        if (!Array.isArray(body.items)) {
          throw badRequest('El campo "items" debe ser un arreglo.');
        }
        items = body.items.map((rawItem, idx) => {
          const obj = asRecord(rawItem, `items[${idx}]`);
          const rolCodigo = optionalEnum(obj, 'rolCodigo', ROLE_CODES);
          const rolId = optionalString(obj, 'rolId') ?? undefined;
          return {
            titulo: requireString(obj, 'titulo'),
            descripcion: optionalString(obj, 'descripcion'),
            rolCodigo,
            rolId,
            trabajadorAsignadoId: optionalString(obj, 'trabajadorAsignadoId'),
            visibleCliente: optionalBoolean(obj, 'visibleCliente'),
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
            materialId: requireString(obj, 'materialId'),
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

      const created = comandaRepo.createComanda(
        {
          proyectoId,
          clienteId,
          titulo,
          tipoTrabajo,
          prioridad,
          especificacion3dJson: optionalString(body, 'especificacion3dJson'),
          resumenPublico: optionalString(body, 'resumenPublico'),
          notasInternas: optionalString(body, 'notasInternas'),
          costoDirectoUsd: optionalNumber(body, 'costoDirectoUsd', { min: 0 }),
          margenPct: optionalNumber(body, 'margenPct', { min: 0 }),
          precioVentaUsd: optionalNumber(body, 'precioVentaUsd', { min: 0 }),
          fechaEntregaEstimada: optionalString(body, 'fechaEntregaEstimada'),
          items,
          materiales,
          adjuntos,
        },
        request.authUser!,
      );

      return reply.code(201).send(created);
    },
  );

  app.patch<{ Params: { id: string; itemId: string } }>(
    '/api/comandas/:id/items/:itemId',
    { preHandler: guards.requireAuth },
    async (request) => {
      const body = asRecord(request.body);
      const estado = requireEnum(body.estado, ITEM_ESTADOS, 'estado');
      const nota = optionalString(body, 'nota') ?? undefined;

      return comandaRepo.updateComandaItemEstado(
        request.params.id,
        request.params.itemId,
        estado,
        request.authUser!,
        nota,
      );
    },
  );

  app.post<{ Params: { id: string } }>(
    '/api/comandas/:id/adjuntos',
    { preHandler: guards.requireAuth },
    async (request, reply) => {
      const adjunto = parseAdjuntoInput(request.body);
      const created = comandaRepo.addAdjunto(
        request.params.id,
        adjunto,
        request.authUser!,
      );
      return reply.code(201).send(created);
    },
  );

  app.get<{ Params: { id: string } }>(
    '/api/comandas/:id/auditoria',
    { preHandler: guards.requireAdmin },
    async (request) => {
      return comandaRepo.listAuditoria(request.params.id);
    },
  );
}
