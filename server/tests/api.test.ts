import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { openDatabase, type SqlDatabase } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';
import type {
  AuthUser,
  ComandaDetail,
  ComandaSummary,
  EmpleadoSummary,
  MaterialRecord,
  ProgressMetrics,
  PublicComandaView,
  RoleInfo,
  SesionEmpleadoRecord,
} from '../src/types.js';

interface LoginResponse {
  token: string;
  loginAt: string;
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

describe('Agencia Pugblicidad API — ERD Oficial 12 tablas + 10 roles', () => {
  let db: SqlDatabase;
  let app: FastifyInstance;

  beforeEach(async () => {
    db = await openDatabase(':memory:');
    await seedDatabase(db);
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

  it('2. Auth + sesiones_empleados: login, logout_at, cambio de rol vivo en DB y usuario inactivo (401)', async () => {
    // Password incorrecta -> 401
    const badPwd = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { usuario: 'admin', password: 'WrongPassword!' },
    });
    expect(badPwd.statusCode).toBe(401);

    // Login válido como corte_laser
    const laser = await loginAs(app, 'corte_laser', 'Taller123!');
    expect(laser.user.rolCodigo).toBe('corte_laser');
    expect(laser.user.rolNombre).toBe('Corte Láser');
    expect(laser.user.esAdmin).toBe(false);
    expect(laser.loginAt).toBeTruthy();

    // Admin verifica sesión activa en /api/sesiones (logout_at === null)
    const admin = await loginAs(app, 'admin', 'Admin123!');
    const sesionesActivasRes = await app.inject({
      method: 'GET',
      url: '/api/sesiones',
      headers: bearer(admin.token),
    });
    expect(sesionesActivasRes.statusCode).toBe(200);
    const sesionesActivas = sesionesActivasRes.json<SesionEmpleadoRecord[]>();
    const laserSession = sesionesActivas.find((s) => s.empleadoUsuario === 'corte_laser')!;
    expect(laserSession).toBeTruthy();
    expect(laserSession.logoutAt).toBeNull();
    expect(laserSession.activa).toBe(true);

    // /api/roles expone los 10 roles incluyendo Corte Láser
    const rolesRes = await app.inject({
      method: 'GET',
      url: '/api/roles',
      headers: bearer(laser.token),
    });
    expect(rolesRes.statusCode).toBe(200);
    const roles = rolesRes.json<RoleInfo[]>();
    expect(roles).toHaveLength(10);
    expect(roles.some((r) => r.codigo === 'corte_laser' && r.nombre === 'Corte Láser')).toBe(true);

    // Antes del cambio de rol -> 403 en métricas
    const beforePromote = await app.inject({
      method: 'GET',
      url: '/api/metricas/avance',
      headers: bearer(laser.token),
    });
    expect(beforePromote.statusCode).toBe(403);

    // Promover a administrador en DB sin emitir nuevo token
    const promoteRes = await app.inject({
      method: 'PATCH',
      url: `/api/empleados/${laser.user.id}`,
      headers: bearer(admin.token),
      payload: { rolCodigo: 'administrador' },
    });
    expect(promoteRes.statusCode).toBe(200);
    expect(promoteRes.json<EmpleadoSummary>().rolCodigo).toBe('administrador');

    // Mismo token refleja el nuevo rol EN VIVO
    const afterPromote = await app.inject({
      method: 'GET',
      url: '/api/metricas/avance',
      headers: bearer(laser.token),
    });
    expect(afterPromote.statusCode).toBe(200);

    // Logout puebla logout_at y revoca el token inmediatamente
    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: bearer(laser.token),
    });
    expect(logoutRes.statusCode).toBe(200);

    const meAfterLogout = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: bearer(laser.token),
    });
    expect(meAfterLogout.statusCode).toBe(401);

    const sesionesPostLogout = (
      await app.inject({
        method: 'GET',
        url: '/api/sesiones',
        headers: bearer(admin.token),
      })
    ).json<SesionEmpleadoRecord[]>();
    const closedSession = sesionesPostLogout.find((s) => s.id === laserSession.id)!;
    expect(closedSession.logoutAt).toBeTruthy();
    expect(closedSession.activa).toBe(false);

    // Desactivar empleado -> login 401
    await app.inject({
      method: 'PATCH',
      url: `/api/empleados/${laser.user.id}`,
      headers: bearer(admin.token),
      payload: { rolCodigo: 'corte_laser', activo: false },
    });
    const inactiveLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { usuario: 'corte_laser', password: 'Taller123!' },
    });
    expect(inactiveLogin.statusCode).toBe(401);
  });

  it('3. RBAC: Corte Láser marca su etapa en PUG-9X4K2M, recibe 403 en otras etapas/admin y no ve costos ni comprobante', async () => {
    const laser = await loginAs(app, 'corte_laser', 'Taller123!');

    // 403 en endpoints solo-admin
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/metricas/avance',
          headers: bearer(laser.token),
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/sesiones',
          headers: bearer(laser.token),
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/empleados',
          headers: bearer(laser.token),
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: '/api/materiales/1',
          headers: bearer(laser.token),
          payload: { costoUnitarioActual: 99 },
        })
      ).statusCode,
    ).toBe(403);

    // Materiales NO exponen costoUnitarioActual
    const mats = (
      await app.inject({
        method: 'GET',
        url: '/api/materiales',
        headers: bearer(laser.token),
      })
    ).json<MaterialRecord[]>();
    expect(mats.length).toBeGreaterThan(0);
    for (const m of mats) {
      expect('costoUnitarioActual' in m).toBe(false);
    }

    // Solo ve comandas con etapas de su rol (incluye PUG-9X4K2M y PUG-5D8V3K) y NO ve costos/márgenes/precios
    const list = (
      await app.inject({
        method: 'GET',
        url: '/api/comandas',
        headers: bearer(laser.token),
      })
    ).json<ComandaSummary[]>();
    expect(list.length).toBeGreaterThanOrEqual(2);
    expect(list.some((c) => c.codigoComanda === 'PUG-9X4K2M')).toBe(true);
    expect(list.some((c) => c.codigoComanda === 'PUG-5D8V3K')).toBe(true);
    const yeidiSummary = list.find((c) => c.codigoComanda === 'PUG-9X4K2M')!;
    expect('costoMaterialesUsd' in yeidiSummary).toBe(false);
    expect('margenPct' in yeidiSummary).toBe(false);
    expect('precioVentaUsd' in yeidiSummary).toBe(false);
    // notasInternas SÍ es visible para taller/admin
    expect(yeidiSummary.notasInternas).toBeTruthy();

    // Detalle oculta comprobante y costos en materiales
    const detail = (
      await app.inject({
        method: 'GET',
        url: `/api/comandas/${yeidiSummary.id}`,
        headers: bearer(laser.token),
      })
    ).json<ComandaDetail>();
    expect(detail.adjuntos.every((a) => a.tipo !== 'comprobante')).toBe(true);
    expect(detail.adjuntos).toHaveLength(2);
    for (const m of detail.materiales) {
      expect('costoUnitarioSnapshot' in m).toBe(false);
      expect('subtotalSnapshot' in m).toBe(false);
    }

    const plotterStage = detail.etapas.find((e) => e.rolCodigo === 'plotter')!;
    const armadoStage = detail.etapas.find((e) => e.rolCodigo === 'armador')!;
    const laserStage = detail.etapas.find((e) => e.rolCodigo === 'corte_laser')!;

    // 403 en etapas de Plotter y Armado
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/comandas/${detail.id}/checklist/${plotterStage.checklist[0]!.id}`,
          headers: bearer(laser.token),
          payload: { completado: false },
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await app.inject({
          method: 'PATCH',
          url: `/api/comandas/${detail.id}/checklist/${armadoStage.checklist[0]!.id}`,
          headers: bearer(laser.token),
          payload: { completado: true },
        })
      ).statusCode,
    ).toBe(403);

    // 200 en check de su propia etapa (Corte láser)
    const okToggle = await app.inject({
      method: 'PATCH',
      url: `/api/comandas/${detail.id}/checklist/${laserStage.checklist[0]!.id}`,
      headers: bearer(laser.token),
      payload: { completado: true },
    });
    expect(okToggle.statusCode).toBe(200);
    const updated = okToggle.json<ComandaDetail>();
    const updatedLaserStage = updated.etapas.find((e) => e.rolCodigo === 'corte_laser')!;
    expect(updatedLaserStage.estado).toBe('en_proceso');
    expect(updatedLaserStage.iniciadaAt).toBeTruthy();
    expect(updatedLaserStage.checklist[0]!.completadoPor).toBe(laser.user.id);
  });

  it('4. Público aislado: PUG-9X4K2M devuelve items, etapas y adjuntos diseno/referencia sin datos privados', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/public/comandas/${encodeURIComponent('  pug-9x4k2m  ')}`,
    });
    expect(res.statusCode).toBe(200);

    const body = res.json<PublicComandaView & Record<string, unknown>>();
    expect(body.codigoComanda).toBe('PUG-9X4K2M');
    expect(body.clienteNombre).toBe('Yeidibeth E***');
    expect(body.items.some((i) => i.producto === 'Cuadro de fotografía en MDF')).toBe(true);
    expect(body.etapas.map((e) => e.orden)).toEqual([1, 2, 3, 4]);
    expect(body.adjuntos).toHaveLength(2);
    expect(body.adjuntos.every((a) => a.tipo === 'diseno' || a.tipo === 'referencia')).toBe(true);

    // Ausencia estricta de datos privados/financieros
    expect('documento' in body).toBe(false);
    expect('telefono' in body).toBe(false);
    expect('email' in body).toBe(false);
    expect('notasInternas' in body).toBe(false);
    expect('costoMaterialesUsd' in body).toBe(false);
    expect('margenPct' in body).toBe(false);
    expect('precioVentaUsd' in body).toBe(false);

    for (const etapa of body.etapas) {
      for (const ck of etapa.checklist) {
        expect('completadoPor' in ck).toBe(false);
        expect('completadoPorNombre' in ck).toBe(false);
      }
    }
    for (const adj of body.adjuntos) {
      expect('subidoPor' in adj).toBe(false);
      expect('subidoPorNombre' in adj).toBe(false);
    }

    // Código inexistente -> 404 uniforme
    const missing = await app.inject({
      method: 'GET',
      url: '/api/public/comandas/PUG-ZZZZZZ',
    });
    expect(missing.statusCode).toBe(404);
  });

  it('5. Snapshot de costos: cambiar costo_unitario_actual en materiales NO altera comandas históricas', async () => {
    const admin = await loginAs(app, 'admin', 'Admin123!');
    const mats = (
      await app.inject({
        method: 'GET',
        url: '/api/materiales',
        headers: bearer(admin.token),
      })
    ).json<MaterialRecord[]>();
    const mdf = mats.find((m) => m.nombre === 'MDF')!;
    expect(mdf.costoUnitarioActual).toBe(22);

    // PUG-9X4K2M histórica tiene MDF (2 * $22 = $44) + Vinilo (1.5 * $12 = $18) = $62
    const cmd1Before = (
      await app.inject({
        method: 'GET',
        url: '/api/comandas/1',
        headers: bearer(admin.token),
      })
    ).json<ComandaDetail>();
    const mdfLineBefore = cmd1Before.materiales.find((m) => m.materialNombre === 'MDF')!;
    expect(mdfLineBefore.costoUnitarioSnapshot).toBe(22);
    expect(cmd1Before.costoMaterialesUsd).toBe(62);

    // Subir costo actual de MDF a $55
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/materiales/${mdf.id}`,
      headers: bearer(admin.token),
      payload: { costoUnitarioActual: 55 },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json<MaterialRecord>().costoUnitarioActual).toBe(55);

    // Confirmar snapshot histórico intacto ($22 y $62 total)
    const cmd1After = (
      await app.inject({
        method: 'GET',
        url: '/api/comandas/1',
        headers: bearer(admin.token),
      })
    ).json<ComandaDetail>();
    const mdfLineAfter = cmd1After.materiales.find((m) => m.materialNombre === 'MDF')!;
    expect(mdfLineAfter.costoUnitarioSnapshot).toBe(22);
    expect(mdfLineAfter.subtotalSnapshot).toBe(44);
    expect(cmd1After.costoMaterialesUsd).toBe(62);

    // Una comanda nueva SÍ toma el precio nuevo ($55)
    const newCmdRes = await app.inject({
      method: 'POST',
      url: '/api/comandas',
      headers: bearer(admin.token),
      payload: {
        proyectoId: 1,
        margenPct: 50,
        items: [{ producto: 'Base MDF Nueva', medida: '60x60 cm', cantidad: 1 }],
        etapas: [{ rolCodigo: 'corte_laser', nombreEtapa: 'Corte láser', checklist: ['Cortar pieza'] }],
        materiales: [{ materialId: mdf.id, cantidad: 2 }],
      },
    });
    expect(newCmdRes.statusCode).toBe(201);
    const newCmd = newCmdRes.json<ComandaDetail>();
    expect(newCmd.materiales[0]!.costoUnitarioSnapshot).toBe(55);
    expect(newCmd.costoMaterialesUsd).toBe(110);
    expect(newCmd.precioVentaUsd).toBe(165);
  });

  it('6. Cascada checklist -> etapa -> comanda.estado_general y actualización de métricas', async () => {
    const admin = await loginAs(app, 'admin', 'Admin123!');
    const laser = await loginAs(app, 'corte_laser', 'Taller123!');

    // Crear comanda con 1 etapa (Corte láser) y 2 checks
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/comandas',
      headers: bearer(admin.token),
      payload: {
        proyectoId: 1,
        items: [{ producto: 'Llavero MDF', medida: '5x5 cm', cantidad: 50 }],
        etapas: [
          {
            rolCodigo: 'corte_laser',
            nombreEtapa: 'Corte láser',
            checklist: ['Configurar potencia', 'Cortar lote 50 unidades'],
          },
        ],
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json<ComandaDetail>();
    expect(created.estadoGeneral).toBe('pendiente');
    expect(created.progresoPct).toBe(0);

    const [ck1, ck2] = created.etapas[0]!.checklist;

    // 1. Marcar primer check -> etapa 'en_proceso', comanda 'en_proceso', progreso 50%
    const step1 = (
      await app.inject({
        method: 'PATCH',
        url: `/api/comandas/${created.id}/checklist/${ck1!.id}`,
        headers: bearer(laser.token),
        payload: { completado: true },
      })
    ).json<ComandaDetail>();
    expect(step1.etapas[0]!.estado).toBe('en_proceso');
    expect(step1.estadoGeneral).toBe('en_proceso');
    expect(step1.progresoPct).toBe(50);

    // 2. Marcar segundo check -> etapa 'completada', comanda 'completada', progreso 100%
    const step2 = (
      await app.inject({
        method: 'PATCH',
        url: `/api/comandas/${created.id}/checklist/${ck2!.id}`,
        headers: bearer(laser.token),
        payload: { completado: true },
      })
    ).json<ComandaDetail>();
    expect(step2.etapas[0]!.estado).toBe('completada');
    expect(step2.etapas[0]!.completadaAt).toBeTruthy();
    expect(step2.estadoGeneral).toBe('completada');
    expect(step2.progresoPct).toBe(100);

    // 3. Admin verifica métricas porComanda, porEmpleado (sesionActiva/ultimoLoginAt) y porRol
    const metricsRes = await app.inject({
      method: 'GET',
      url: '/api/metricas/avance',
      headers: bearer(admin.token),
    });
    expect(metricsRes.statusCode).toBe(200);
    const metrics = metricsRes.json<ProgressMetrics>();

    const cmdMetric = metrics.porComanda.find((c) => c.id === created.id)!;
    expect(cmdMetric.progresoPct).toBe(100);
    expect(cmdMetric.estadoGeneral).toBe('completada');

    const laserEmpMetric = metrics.porEmpleado.find((e) => e.usuario === 'corte_laser')!;
    expect(laserEmpMetric.checksCompletados).toBe(2);
    expect(laserEmpMetric.sesionActiva).toBe(true);
    expect(laserEmpMetric.ultimoLoginAt).toBeTruthy();

    const laserRolMetric = metrics.porRol.find((r) => r.rolCodigo === 'corte_laser')!;
    expect(laserRolMetric.etapasCompletadas).toBe(1);
    expect(laserRolMetric.checksCompletados).toBe(2);

    // 4. Admin marca comanda como entregada
    const deliveredRes = await app.inject({
      method: 'PATCH',
      url: `/api/comandas/${created.id}/estado`,
      headers: bearer(admin.token),
      payload: { estadoGeneral: 'entregada' },
    });
    expect(deliveredRes.statusCode).toBe(200);
    expect(deliveredRes.json<ComandaDetail>().estadoGeneral).toBe('entregada');
  });

  it('7. Conexión inteligente en NODE_ENV=test e idempotencia estricta de seedDatabase', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevUrl = process.env.TURSO_DATABASE_URL;
    const prevToken = process.env.TURSO_AUTH_TOKEN;

    process.env.NODE_ENV = 'test';
    process.env.TURSO_DATABASE_URL = 'libsql://fake-test-host.turso.io';
    process.env.TURSO_AUTH_TOKEN = 'fake-token';

    let testDb: SqlDatabase | null = null;
    try {
      testDb = await openDatabase();
      expect(testDb.url).toBe(':memory:');
      expect(testDb.isRemote).toBe(false);

      const firstSeed = await seedDatabase(testDb);
      expect(firstSeed.seeded).toBe(true);
      const secondSeed = await seedDatabase(testDb);
      expect(secondSeed.seeded).toBe(false);

      const rolesCount = await testDb.get<{ count: number }>('SELECT COUNT(*) AS count FROM roles');
      const empCount = await testDb.get<{ count: number }>('SELECT COUNT(*) AS count FROM empleados');
      const cmdCount = await testDb.get<{ count: number }>('SELECT COUNT(*) AS count FROM comandas');
      expect(Number(rolesCount?.count)).toBe(10);
      expect(Number(empCount?.count)).toBe(10);
      expect(Number(cmdCount?.count)).toBe(5);
    } finally {
      testDb?.close();
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevUrl === undefined) delete process.env.TURSO_DATABASE_URL;
      else process.env.TURSO_DATABASE_URL = prevUrl;
      if (prevToken === undefined) delete process.env.TURSO_AUTH_TOKEN;
      else process.env.TURSO_AUTH_TOKEN = prevToken;
    }
  });

  it('8. Bandeja operativa: desaparece al completar etapa y reaparece si Admin devuelve o desmarca check', async () => {
    const plotter = await loginAs(app, 'plotter', 'Taller123!');
    const admin = await loginAs(app, 'admin', 'Admin123!');

    // 1. Plotter ve PUG-9X4K2M, PUG-5D8V3K y PUG-3M6T9H inicialmente
    const initialList = (
      await app.inject({
        method: 'GET',
        url: '/api/comandas',
        headers: bearer(plotter.token),
      })
    ).json<ComandaSummary[]>();
    const yeidiSummary = initialList.find((c) => c.codigoComanda === 'PUG-9X4K2M')!;
    expect(yeidiSummary).toBeTruthy();
    expect(initialList.some((c) => c.codigoComanda === 'PUG-5D8V3K')).toBe(true);
    expect(initialList.some((c) => c.codigoComanda === 'PUG-3M6T9H')).toBe(true);

    // 2. Plotter marca el último check pendiente de su etapa en PUG-9X4K2M
    const detailBefore = (
      await app.inject({
        method: 'GET',
        url: `/api/comandas/${yeidiSummary.id}`,
        headers: bearer(plotter.token),
      })
    ).json<ComandaDetail>();
    const plotterStage = detailBefore.etapas.find((e) => e.rolCodigo === 'plotter')!;
    const pendingCheck = plotterStage.checklist.find((ck) => !ck.completado)!;

    const completeRes = await app.inject({
      method: 'PATCH',
      url: `/api/comandas/${yeidiSummary.id}/checklist/${pendingCheck.id}`,
      headers: bearer(plotter.token),
      payload: { completado: true },
    });
    expect(completeRes.statusCode).toBe(200);
    expect(
      completeRes.json<ComandaDetail>().etapas.find((e) => e.id === plotterStage.id)!.estado,
    ).toBe('completada');

    // Plotter ya NO ve PUG-9X4K2M en su bandeja
    const afterCompleteList = (
      await app.inject({
        method: 'GET',
        url: '/api/comandas',
        headers: bearer(plotter.token),
      })
    ).json<ComandaSummary[]>();
    expect(afterCompleteList.some((c) => c.codigoComanda === 'PUG-9X4K2M')).toBe(false);
    expect(afterCompleteList.some((c) => c.codigoComanda === 'PUG-5D8V3K')).toBe(true);
    expect(afterCompleteList.some((c) => c.codigoComanda === 'PUG-3M6T9H')).toBe(true);

    // 3. Plotter recibe 403 si intenta devolver una etapa
    const forbiddenReopen = await app.inject({
      method: 'POST',
      url: `/api/comandas/${yeidiSummary.id}/etapas/${plotterStage.id}/devolver`,
      headers: bearer(plotter.token),
      payload: { motivo: 'Intento no autorizado' },
    });
    expect(forbiddenReopen.statusCode).toBe(403);

    // 4. Admin sigue viendo PUG-9X4K2M y la devuelve al rol con motivo
    const adminList = (
      await app.inject({
        method: 'GET',
        url: '/api/comandas',
        headers: bearer(admin.token),
      })
    ).json<ComandaSummary[]>();
    expect(adminList.some((c) => c.codigoComanda === 'PUG-9X4K2M')).toBe(true);

    const reopenRes = await app.inject({
      method: 'POST',
      url: `/api/comandas/${yeidiSummary.id}/etapas/${plotterStage.id}/devolver`,
      headers: bearer(admin.token),
      payload: { motivo: 'Repetir laminado por burbuja' },
    });
    expect(reopenRes.statusCode).toBe(200);
    const reopened = reopenRes.json<ComandaDetail>();
    const reopenedStage = reopened.etapas.find((e) => e.id === plotterStage.id)!;
    expect(reopenedStage.estado).toBe('en_proceso');
    expect(reopenedStage.completadaAt).toBeNull();
    expect(reopenedStage.checklist.every((ck) => !ck.completado)).toBe(true);
    expect(reopened.notasInternas).toContain('[Devolución Admin — Plotter impresión]: Repetir laminado por burbuja');

    // Plotter vuelve a ver PUG-9X4K2M en su bandeja
    const afterReopenList = (
      await app.inject({
        method: 'GET',
        url: '/api/comandas',
        headers: bearer(plotter.token),
      })
    ).json<ComandaSummary[]>();
    expect(afterReopenList.some((c) => c.codigoComanda === 'PUG-9X4K2M')).toBe(true);

    // 5. Plotter vuelve a completar todos los checks y Admin desmarca solo uno
    for (const ck of reopenedStage.checklist) {
      const ckRes = await app.inject({
        method: 'PATCH',
        url: `/api/comandas/${yeidiSummary.id}/checklist/${ck.id}`,
        headers: bearer(plotter.token),
        payload: { completado: true },
      });
      expect(ckRes.statusCode).toBe(200);
    }

    const hiddenAgain = (
      await app.inject({
        method: 'GET',
        url: '/api/comandas',
        headers: bearer(plotter.token),
      })
    ).json<ComandaSummary[]>();
    expect(hiddenAgain.some((c) => c.codigoComanda === 'PUG-9X4K2M')).toBe(false);

    const adminUncheck = await app.inject({
      method: 'PATCH',
      url: `/api/comandas/${yeidiSummary.id}/checklist/${reopenedStage.checklist[0]!.id}`,
      headers: bearer(admin.token),
      payload: { completado: false },
    });
    expect(adminUncheck.statusCode).toBe(200);

    const visibleAgain = (
      await app.inject({
        method: 'GET',
        url: '/api/comandas',
        headers: bearer(plotter.token),
      })
    ).json<ComandaSummary[]>();
    expect(visibleAgain.some((c) => c.codigoComanda === 'PUG-9X4K2M')).toBe(true);
  });

  it('9. Modelo 3D por comanda: las semillas traen especificacion3dJson distinta y solo Admin puede asociarlo', async () => {
    const admin = await loginAs(app, 'admin', 'Admin123!');
    const plotter = await loginAs(app, 'plotter', 'Taller123!');

    const list = (
      await app.inject({ method: 'GET', url: '/api/comandas', headers: bearer(admin.token) })
    ).json<ComandaSummary[]>();
    const specs = new Set<string>();
    for (const c of list) {
      const detail = (
        await app.inject({
          method: 'GET',
          url: `/api/comandas/${c.id}`,
          headers: bearer(admin.token),
        })
      ).json<ComandaDetail>();
      expect(detail.especificacion3dJson, `Falta modelo 3D en ${c.codigoComanda}`).toBeTruthy();
      JSON.parse(detail.especificacion3dJson!);
      specs.add(detail.especificacion3dJson!);
    }
    expect(specs.size).toBe(list.length);

    const target = list[0]!;
    const newSpec = JSON.stringify({ jobType: 'neon', text: 'NUEVO', widthCm: 100, heightCm: 40 });

    const forbiddenRes = await app.inject({
      method: 'PATCH',
      url: `/api/comandas/${target.id}/modelo3d`,
      headers: bearer(plotter.token),
      payload: { especificacion3dJson: newSpec },
    });
    expect(forbiddenRes.statusCode).toBe(403);

    const invalidRes = await app.inject({
      method: 'PATCH',
      url: `/api/comandas/${target.id}/modelo3d`,
      headers: bearer(admin.token),
      payload: { especificacion3dJson: 'no-es-json' },
    });
    expect(invalidRes.statusCode).toBe(400);

    const okRes = await app.inject({
      method: 'PATCH',
      url: `/api/comandas/${target.id}/modelo3d`,
      headers: bearer(admin.token),
      payload: { especificacion3dJson: newSpec },
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json<ComandaDetail>().especificacion3dJson).toBe(newSpec);
  });
});
