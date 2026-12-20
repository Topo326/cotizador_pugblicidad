import type { FastifyInstance } from 'fastify';
import { badRequest } from '../errors.js';
import type { AuthGuards } from '../middleware/auth.js';
import type { AuthRepository } from '../repositories/AuthRepository.js';
import type { CatalogRepository } from '../repositories/CatalogRepository.js';
import type { RoleCode } from '../types.js';
import {
  asRecord,
  optionalBoolean,
  optionalEnum,
  optionalNumber,
  optionalPositiveInt,
  optionalString,
  parsePositiveIntParam,
  requireNumber,
  requirePositiveInt,
  requireString,
  validateUsuario,
} from '../utils/validation.js';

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

export function registerCatalogRoutes(
  app: FastifyInstance,
  catalogRepo: CatalogRepository,
  authRepo: AuthRepository,
  guards: AuthGuards,
): void {
  // --- Roles ---
  app.get('/api/roles', { preHandler: guards.requireAuth }, async () => {
    return await catalogRepo.listRoles();
  });

  // --- Empleados (solo Admin) ---
  app.get('/api/empleados', { preHandler: guards.requireAdmin }, async () => {
    return await catalogRepo.listEmpleados();
  });

  app.post('/api/empleados', { preHandler: guards.requireAdmin }, async (request, reply) => {
    const body = asRecord(request.body);
    const password = requireString(body, 'password');
    if (password.length < 6) {
      throw badRequest('La contraseña debe tener al menos 6 caracteres.');
    }

    const created = await catalogRepo.createEmpleado({
      nombre: requireString(body, 'nombre', { maxLength: 120 }),
      usuario: validateUsuario(body.usuario, 'usuario'),
      password,
      rolId: optionalPositiveInt(body, 'rolId'),
      rolCodigo: optionalEnum(body, 'rolCodigo', ROLE_CODES),
      activo: optionalBoolean(body, 'activo'),
    });

    return reply.code(201).send(created);
  });

  app.patch<{ Params: { id: string } }>(
    '/api/empleados/:id',
    { preHandler: guards.requireAdmin },
    async (request) => {
      const id = parsePositiveIntParam(request.params.id, 'id');
      const body = asRecord(request.body);
      return await catalogRepo.updateEmpleado(id, {
        nombre: optionalString(body, 'nombre') ?? undefined,
        password: optionalString(body, 'password') ?? undefined,
        rolId: optionalPositiveInt(body, 'rolId'),
        rolCodigo: optionalEnum(body, 'rolCodigo', ROLE_CODES),
        activo: optionalBoolean(body, 'activo'),
      });
    },
  );

  // --- Sesiones (solo Admin) ---
  app.get<{ Querystring: { limit?: string } }>(
    '/api/sesiones',
    { preHandler: guards.requireAdmin },
    async (request) => {
      const rawLimit = request.query?.limit;
      const limit = rawLimit ? Number.parseInt(rawLimit, 10) : 100;
      return await authRepo.listSesiones(Number.isFinite(limit) ? limit : 100);
    },
  );

  // --- Clientes ---
  app.get('/api/clientes', { preHandler: guards.requireAuth }, async (request) => {
    const user = request.authUser!;
    return await catalogRepo.listClientes(user.esAdmin || user.puedeCrearComandas);
  });

  app.post(
    '/api/clientes',
    { preHandler: guards.requireRoles('administrador', 'atencion_cliente') },
    async (request, reply) => {
      const body = asRecord(request.body);
      const created = await catalogRepo.createCliente({
        nombre: requireString(body, 'nombre'),
        documento: optionalString(body, 'documento'),
        telefono: optionalString(body, 'telefono'),
        email: optionalString(body, 'email'),
      });
      return reply.code(201).send(created);
    },
  );

  // --- Proyectos ---
  app.get('/api/proyectos', { preHandler: guards.requireAuth }, async () => {
    return await catalogRepo.listProyectos();
  });

  app.post(
    '/api/proyectos',
    { preHandler: guards.requireRoles('administrador', 'atencion_cliente') },
    async (request, reply) => {
      const body = asRecord(request.body);
      const created = await catalogRepo.createProyecto({
        clienteId: requirePositiveInt(body, 'clienteId'),
        nombre: requireString(body, 'nombre'),
        descripcion: optionalString(body, 'descripcion'),
      });
      return reply.code(201).send(created);
    },
  );

  // --- Materiales ---
  app.get('/api/materiales', { preHandler: guards.requireAuth }, async (request) => {
    return await catalogRepo.listMateriales(request.authUser!.puedeVerCostos);
  });

  app.post('/api/materiales', { preHandler: guards.requireAdmin }, async (request, reply) => {
    const body = asRecord(request.body);
    const created = await catalogRepo.createMaterial({
      nombre: requireString(body, 'nombre'),
      unidad: requireString(body, 'unidad'),
      costoUnitarioActual: requireNumber(body, 'costoUnitarioActual', { min: 0 }),
      activo: optionalBoolean(body, 'activo'),
    });
    return reply.code(201).send(created);
  });

  app.patch<{ Params: { id: string } }>(
    '/api/materiales/:id',
    { preHandler: guards.requireAdmin },
    async (request) => {
      const id = parsePositiveIntParam(request.params.id, 'id');
      const body = asRecord(request.body);
      return await catalogRepo.updateMaterial(id, {
        nombre: optionalString(body, 'nombre') ?? undefined,
        unidad: optionalString(body, 'unidad') ?? undefined,
        costoUnitarioActual: optionalNumber(body, 'costoUnitarioActual', { min: 0 }),
        activo: optionalBoolean(body, 'activo'),
      });
    },
  );
}
