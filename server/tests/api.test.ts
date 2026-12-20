import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { openDatabase, type SqlDatabase } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';
import type {
  AuditoriaRecord,
  AuthUser,
  ComandaDetail,
  ComandaSummary,
  MaterialRecord,
  ProgressMetrics,
  PublicComandaView,
  WorkerSummary,
} from '../src/types.js';

interface LoginResponse {
  token: string;
  expiresAt: string;
  user: AuthUser;
}

async function loginAs(
  app: FastifyInstance,
  usuario: string,
  password: string,
): Promise<LoginResponse> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { usuario, password },
  });
  expect(res.statusCode, `Login fallo para ${usuario}: ${res.body}`).toBe(200);
  return res.json<LoginResponse>();
}

function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}

describe('Agencia Pugblicidad API (Fastify + SQLite + RBAC)', () => {
  let db: SqlDatabase;
  let app: FastifyInstance;

  beforeEach(async () => {
    db = openDatabase(':memory:');
    seedDatabase(db);
    app = buildApp(db);
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
    db.close();
  });

  it('1. GET /api/health responde 200', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ status: string; service: string }>();
    expect(body.status).toBe('ok');
    expect(body.service).toBe('cotizador-pugblicidad-api');
  });

  it('2. Auth: login válido, password inválida (401), usuario inactivo (401), /me, logout revoca y cambio de rol vivo en DB', async () => {
    // Password incorrecta -> 401
    const badPwd = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { usuario: 'admin', password: 'WrongPassword!' },
    });
    expect(badPwd.statusCode).toBe(401);

    // Login válido como armador
    const armadorLogin = await loginAs(app, 'armador', 'Taller123!');
    expect(armadorLogin.user.rolCodigo).toBe('armador');
    expect(armadorLogin.user.esAdmin).toBe(false);

    // /api/auth/me responde el usuario autenticado
    const meRes = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: bearer(armadorLogin.token),
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json<{ user: AuthUser }>().user.usuario).toBe('armador');

    // Antes del cambio de rol, NO puede ver métricas
    const beforeRoleChange = await app.inject({
      method: 'GET',
      url: '/api/metricas/avance',
      headers: bearer(armadorLogin.token),
    });
    expect(beforeRoleChange.statusCode).toBe(403);

    // Promover al trabajador a administrador directamente en la DB (sin emitir nuevo token)
    const adminLogin = await loginAs(app, 'admin', 'Admin123!');
    const promoteRes = await app.inject({
      method: 'PATCH',
      url: `/api/trabajadores/${armadorLogin.user.id}`,
      headers: bearer(adminLogin.token),
      payload: { rolCodigo: 'administrador' },
    });
    expect(promoteRes.statusCode).toBe(200);
    expect(promoteRes.json<WorkerSummary>().rolCodigo).toBe('administrador');

    // El MISMO token del armador ahora refleja permisos de administrador EN VIVO
    const afterRoleChange = await app.inject({
      method: 'GET',
      url: '/api/metricas/avance',
      headers: bearer(armadorLogin.token),
    });
    expect(afterRoleChange.statusCode).toBe(200);

    // Degradar y desactivar usuario -> mismo token rechazado inmediatamente y login -> 401
    const deactivateRes = await app.inject({
      method: 'PATCH',
      url: `/api/trabajadores/${armadorLogin.user.id}`,
      headers: bearer(adminLogin.token),
      payload: { rolCodigo: 'armador', activo: false },
    });
    expect(deactivateRes.statusCode).toBe(200);

    const meAfterDeactivate = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: bearer(armadorLogin.token),
    });
    expect(meAfterDeactivate.statusCode).toBe(401);

    const loginInactive = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { usuario: 'armador', password: 'Taller123!' },
    });
    expect(loginInactive.statusCode).toBe(401);

    // Logout revoca el token inmediatamente
    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: bearer(adminLogin.token),
    });
    expect(logoutRes.statusCode).toBe(200);

    const meAfterLogout = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: bearer(adminLogin.token),
    });
    expect(meAfterLogout.statusCode).toBe(401);
  });

  it('3. RBAC: restringe admin endpoints, valida propiedad de etapa y oculta costos/notas internas', async () => {
    const armador = await loginAs(app, 'armador', 'Taller123!');

    // 403 en endpoints solo-admin
    const metricsRes = await app.inject({
      method: 'GET',
      url: '/api/metricas/avance',
      headers: bearer(armador.token),
    });
    expect(metricsRes.statusCode).toBe(403);

    const createMatRes = await app.inject({
      method: 'POST',
      url: '/api/materiales',
      headers: bearer(armador.token),
      payload: {
        codigo: 'MAT-TEST',
        nombre: 'Test Mat',
        categoria: 'laminas',
        unidad: 'm2',
        costoUnitarioUsd: 10,
      },
    });
    expect(createMatRes.statusCode).toBe(403);

    const patchMatRes = await app.inject({
      method: 'PATCH',
      url: '/api/materiales/50000000-0000-4000-8000-000000000001',
      headers: bearer(armador.token),
      payload: { costoUnitarioUsd: 99 },
    });
    expect(patchMatRes.statusCode).toBe(403);

    const workersRes = await app.inject({
      method: 'GET',
      url: '/api/trabajadores',
      headers: bearer(armador.token),
    });
    expect(workersRes.statusCode).toBe(403);

    // Materiales NO exponen costoUnitarioUsd a roles sin puede_ver_costos
    const matsRes = await app.inject({
      method: 'GET',
      url: '/api/materiales',
      headers: bearer(armador.token),
    });
    expect(matsRes.statusCode).toBe(200);
    const mats = matsRes.json<MaterialRecord[]>();
    expect(mats.length).toBeGreaterThan(0);
    for (const mat of mats) {
      expect('costoUnitarioUsd' in mat).toBe(false);
    }

    // Comandas NO exponen costos, márgenes ni notas internas al armador
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/comandas',
      headers: bearer(armador.token),
    });
    expect(listRes.statusCode).toBe(200);
    const comandas = listRes.json<ComandaSummary[]>();
    expect(comandas).toHaveLength(1);
    expect(comandas[0]!.codigo).toBe('CMD-2026-0001');
    expect('costoDirectoUsd' in comandas[0]!).toBe(false);
    expect('margenPct' in comandas[0]!).toBe(false);
    expect('precioVentaUsd' in comandas[0]!).toBe(false);
    expect('notasInternas' in comandas[0]!).toBe(false);

    // Tampoco el detalle expone costos en materiales snapshot
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/comandas/${comandas[0]!.id}`,
      headers: bearer(armador.token),
    });
    expect(detailRes.statusCode).toBe(200);
    const detail = detailRes.json<ComandaDetail>();
    expect(detail.materiales.length).toBeGreaterThan(0);
    for (const mat of detail.materiales) {
      expect('costoUnitarioSnapshotUsd' in mat).toBe(false);
      expect('subtotalSnapshotUsd' in mat).toBe(false);
    }

    // 403 al intentar actualizar una etapa de otro rol (Instalación = 7000...0005)
    const forbiddenStage = await app.inject({
      method: 'PATCH',
      url: `/api/comandas/${detail.id}/items/70000000-0000-4000-8000-000000000005`,
      headers: bearer(armador.token),
      payload: { estado: 'completado' },
    });
    expect(forbiddenStage.statusCode).toBe(403);

    // 200 al actualizar su propia etapa (Armado = 7000...0003)
    const ownStage = await app.inject({
      method: 'PATCH',
      url: `/api/comandas/${detail.id}/items/70000000-0000-4000-8000-000000000003`,
      headers: bearer(armador.token),
      payload: { estado: 'completado', nota: 'LEDs y fuentes probados.' },
    });
    expect(ownStage.statusCode).toBe(200);
    expect(ownStage.json<ComandaDetail>().progresoPct).toBe(50);
  });

  it('4. Público aislado: expone solo datos públicos y 404 uniforme si no existe', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/public/comandas/${encodeURIComponent('  cmd-2026-0001  ')}`,
    });
    expect(res.statusCode).toBe(200);

    const body = res.json<PublicComandaView & Record<string, unknown>>();
    expect(body.codigo).toBe('CMD-2026-0001');
    expect(body.estado).toBe('en_progreso');
    expect(body.progresoPct).toBe(33);
    expect(body.especificacion3dJson).toBeTruthy();
    expect(JSON.parse(body.especificacion3dJson!).text).toBe('CAFE CENTRAL');

    // Solo adjuntos con visible_cliente = 1 (de 2 adjuntos de la comanda, solo 1 es público)
    expect(body.adjuntos).toHaveLength(1);
    expect(body.adjuntos[0]!.nombre).toContain('Aprobado');

    // Campos sensibles estrictamente ausentes
    expect('costoDirectoUsd' in body).toBe(false);
    expect('margenPct' in body).toBe(false);
    expect('precioVentaUsd' in body).toBe(false);
    expect('notasInternas' in body).toBe(false);
    expect('email' in body).toBe(false);
    expect('telefono' in body).toBe(false);
    for (const item of body.items) {
      expect('trabajadorAsignadoId' in item).toBe(false);
      expect('actualizadoPor' in item).toBe(false);
    }

    // Código inexistente -> 404
    const notFoundRes = await app.inject({
      method: 'GET',
      url: '/api/public/comandas/CMD-9999-9999',
    });
    expect(notFoundRes.statusCode).toBe(404);
  });

  it('5. Snapshot de costos: modificar costo del catálogo no altera comandas históricas', async () => {
    const admin = await loginAs(app, 'admin', 'Admin123!');
    const alucobondId = '50000000-0000-4000-8000-000000000001'; // $48/m2

    // Crear nueva comanda con 10 m2 de Alucobond ($480)
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/comandas',
      headers: bearer(admin.token),
      payload: {
        proyectoId: '40000000-0000-4000-8000-000000000001',
        titulo: 'Totem ACM Snapshot Test',
        tipoTrabajo: 'fachada',
        margenPct: 50,
        materiales: [{ materialId: alucobondId, cantidad: 10 }],
        items: [{ titulo: 'Fabricación', rolCodigo: 'fabricador' }],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json<ComandaDetail>();
    expect(created.materiales[0]!.costoUnitarioSnapshotUsd).toBe(48);
    expect(created.materiales[0]!.subtotalSnapshotUsd).toBe(480);
    expect(created.costoDirectoUsd).toBe(480);
    expect(created.precioVentaUsd).toBe(720);

    // Subir precio de Alucobond en el catálogo a $95/m2
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/materiales/${alucobondId}`,
      headers: bearer(admin.token),
      payload: { costoUnitarioUsd: 95 },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json<MaterialRecord>().costoUnitarioUsd).toBe(95);

    // Confirmar que la comanda histórica conserva el snapshot original ($48 y $480)
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/comandas/${created.id}`,
      headers: bearer(admin.token),
    });
    expect(detailRes.statusCode).toBe(200);
    const historic = detailRes.json<ComandaDetail>();
    expect(historic.materiales[0]!.costoUnitarioSnapshotUsd).toBe(48);
    expect(historic.materiales[0]!.subtotalSnapshotUsd).toBe(480);
    expect(historic.costoDirectoUsd).toBe(480);
    expect(historic.precioVentaUsd).toBe(720);
  });

  it('6. Checklist + auditoría + métricas: completar ítem recalcula progreso, audita y actualiza métricas', async () => {
    const admin = await loginAs(app, 'admin', 'Admin123!');
    const armador = await loginAs(app, 'armador', 'Taller123!');
    const comandaId = '60000000-0000-4000-8000-000000000001';
    const armadoItemId = '70000000-0000-4000-8000-000000000003';

    // Armador completa su etapa
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/comandas/${comandaId}/items/${armadoItemId}`,
      headers: bearer(armador.token),
      payload: { estado: 'completado', nota: 'Cableado LED certificado.' },
    });
    expect(patchRes.statusCode).toBe(200);
    const updated = patchRes.json<ComandaDetail>();
    expect(updated.progresoPct).toBe(50);

    const updatedItem = updated.items.find((i) => i.id === armadoItemId)!;
    expect(updatedItem.estado).toBe('completado');
    expect(updatedItem.actualizadoPor).toBe(armador.user.id);
    expect(updatedItem.completadoEn).toBeTruthy();

    // Admin verifica la entrada en auditoría
    const auditRes = await app.inject({
      method: 'GET',
      url: `/api/comandas/${comandaId}/auditoria`,
      headers: bearer(admin.token),
    });
    expect(auditRes.statusCode).toBe(200);
    const audit = auditRes.json<AuditoriaRecord[]>();
    expect(audit.length).toBeGreaterThanOrEqual(5);
    expect(audit[0]!.accion).toBe('item_estado_actualizado');
    expect(audit[0]!.itemId).toBe(armadoItemId);
    expect(audit[0]!.estadoAnterior).toBe('en_progreso');
    expect(audit[0]!.estadoNuevo).toBe('completado');
    expect(audit[0]!.actorTrabajadorId).toBe(armador.user.id);
    expect(audit[0]!.detalle).toContain('Cableado LED certificado.');

    // Admin verifica métricas actualizadas por comanda y por trabajador
    const metricsRes = await app.inject({
      method: 'GET',
      url: '/api/metricas/avance',
      headers: bearer(admin.token),
    });
    expect(metricsRes.statusCode).toBe(200);
    const metrics = metricsRes.json<ProgressMetrics>();

    const cafeMetric = metrics.porComanda.find((c) => c.codigo === 'CMD-2026-0001')!;
    expect(cafeMetric.progresoPct).toBe(50);
    expect(cafeMetric.itemsCompletados).toBe(3);

    const armadorMetric = metrics.porTrabajador.find((w) => w.usuario === 'armador')!;
    expect(armadorMetric.totalAsignados).toBe(1);
    expect(armadorMetric.completados).toBe(1);
    expect(armadorMetric.progresoPct).toBe(100);
  });
});
