import type { FastifyInstance } from 'fastify';
import { badRequest } from '../errors.js';
import type { AuthGuards } from '../middleware/auth.js';
import type { CatalogRepository } from '../repositories/CatalogRepository.js';
import type { ProyectoEstado, RoleCode } from '../types.js';
import {
  asRecord,
  optionalBoolean,
  optionalEnum,
  optionalNumber,
  optionalString,
  requireNumber,
  requireString,
} from '../utils/validation.js';

const PROYECTO_ESTADOS: readonly ProyectoEstado[] = [
  'planificacion',
  'en_produccion',
  'instalacion',
  'completado',
  'cancelado',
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

export function registerCatalogRoutes(
  app: FastifyInstance,
  catalogRepo: CatalogRepository,
  guards: AuthGuards,
): void {
  // --- Roles ---
  app.get('/api/roles', { preHandler: guards.requireAuth }, async () => {
    return catalogRepo.listRoles();
  });

  // --- Trabajadores (solo administrador) ---
  app.get('/api/trabajadores', { preHandler: guards.requireAdmin }, async () => {
    return catalogRepo.listTrabajadores();
  });

  app.post('/api/trabajadores', { preHandler: guards.requireAdmin }, async (request, reply) => {
    const body = asRecord(request.body);
    const password = requireString(body, 'password');
    if (password.length < 6) {
      throw badRequest('La contraseña debe tener al menos 6 caracteres.');
    }

    const created = catalogRepo.createTrabajador({
      nombre: requireString(body, 'nombre'),
      usuario: requireString(body, 'usuario'),
      email: requireString(body, 'email'),
      password,
      rolId: optionalString(body, 'rolId') ?? undefined,
      rolCodigo: optionalEnum(body, 'rolCodigo', ROLE_CODES),
      activo: optionalBoolean(body, 'activo'),
    });

    return reply.code(201).send(created);
  });

  app.patch<{ Params: { id: string } }>(
    '/api/trabajadores/:id',
    { preHandler: guards.requireAdmin },
    async (request) => {
      const body = asRecord(request.body);
      return catalogRepo.updateTrabajador(request.params.id, {
        nombre: optionalString(body, 'nombre') ?? undefined,
        email: optionalString(body, 'email') ?? undefined,
        password: optionalString(body, 'password') ?? undefined,
        rolId: optionalString(body, 'rolId') ?? undefined,
        rolCodigo: optionalEnum(body, 'rolCodigo', ROLE_CODES),
        activo: optionalBoolean(body, 'activo'),
      });
    },
  );

  // --- Clientes ---
  app.get('/api/clientes', { preHandler: guards.requireAuth }, async (request) => {
    const user = request.authUser!;
    return catalogRepo.listClientes(user.esAdmin || user.puedeCrearComandas);
  });

  app.post(
    '/api/clientes',
    { preHandler: guards.requireRoles('administrador', 'atencion_cliente') },
    async (request, reply) => {
      const body = asRecord(request.body);
      const created = catalogRepo.createCliente({
        nombre: requireString(body, 'nombre'),
        empresa: optionalString(body, 'empresa'),
        telefono: optionalString(body, 'telefono'),
        email: optionalString(body, 'email'),
        notasInternas: optionalString(body, 'notasInternas'),
      });
      return reply.code(201).send(created);
    },
  );

  // --- Proyectos ---
  app.get('/api/proyectos', { preHandler: guards.requireAuth }, async () => {
    return catalogRepo.listProyectos();
  });

  app.post(
    '/api/proyectos',
    { preHandler: guards.requireRoles('administrador', 'atencion_cliente') },
    async (request, reply) => {
      const body = asRecord(request.body);
      const created = catalogRepo.createProyecto(
        {
          clienteId: requireString(body, 'clienteId'),
          nombre: requireString(body, 'nombre'),
          descripcion: optionalString(body, 'descripcion'),
          estado: optionalEnum(body, 'estado', PROYECTO_ESTADOS),
          fechaEntregaEstimada: optionalString(body, 'fechaEntregaEstimada'),
        },
        request.authUser!.id,
      );
      return reply.code(201).send(created);
    },
  );

  // --- Materiales ---
  app.get('/api/materiales', { preHandler: guards.requireAuth }, async (request) => {
    return catalogRepo.listMateriales(request.authUser!.puedeVerCostos);
  });

  app.post('/api/materiales', { preHandler: guards.requireAdmin }, async (request, reply) => {
    const body = asRecord(request.body);
    const created = catalogRepo.createMaterial({
      codigo: requireString(body, 'codigo'),
      nombre: requireString(body, 'nombre'),
      categoria: requireString(body, 'categoria'),
      unidad: requireString(body, 'unidad'),
      costoUnitarioUsd: requireNumber(body, 'costoUnitarioUsd', { min: 0 }),
      activo: optionalBoolean(body, 'activo'),
    });
    return reply.code(201).send(created);
  });

  app.patch<{ Params: { id: string } }>(
    '/api/materiales/:id',
    { preHandler: guards.requireAdmin },
    async (request) => {
      const body = asRecord(request.body);
      return catalogRepo.updateMaterial(request.params.id, {
        nombre: optionalString(body, 'nombre') ?? undefined,
        categoria: optionalString(body, 'categoria') ?? undefined,
        unidad: optionalString(body, 'unidad') ?? undefined,
        costoUnitarioUsd: optionalNumber(body, 'costoUnitarioUsd', { min: 0 }),
        activo: optionalBoolean(body, 'activo'),
      });
    },
  );
}
