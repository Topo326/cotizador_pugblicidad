import type { SqlDatabase } from '../db/database.js';
import type { ComandaEstadoGeneral, ProgressMetrics, RoleCode } from '../types.js';
import { roundUsd } from '../utils/validation.js';
import { buildItemsResumen, computeComandaProgressPct } from './ComandaRepository.js';

interface ComandaMetricRow {
  id: number;
  codigo_comanda: string;
  proyecto_nombre: string;
  cliente_nombre: string;
  estado_general: ComandaEstadoGeneral;
  precio_venta_usd: number;
  updated_at: string;
  etapas_total: number;
  etapas_completadas: number;
  checks_total: number;
  checks_completados: number;
  costo_materiales_usd: number;
}

interface ItemBriefRow {
  comanda_id: number;
  producto: string;
  medida: string | null;
  cantidad: number;
}

interface EmpleadoMetricRow {
  empleado_id: number;
  nombre: string;
  usuario: string;
  rol_codigo: RoleCode;
  rol_nombre: string;
  activo: number;
  checks_completados: number;
  etapas_de_su_rol: number;
  ultimo_login_at: string | null;
  sesion_activa: number;
}

interface RoleMetricRow {
  rol_codigo: RoleCode;
  rol_nombre: string;
  etapas_total: number;
  etapas_completadas: number;
  etapas_en_proceso: number;
  checks_total: number;
  checks_completados: number;
}

export class MetricsRepository {
  constructor(private readonly db: SqlDatabase) {}

  getProgressMetrics(): ProgressMetrics {
    const nowIso = new Date().toISOString();

    const porComandaRows = this.db
      .prepare<ComandaMetricRow>(
        `SELECT
           c.id,
           c.codigo_comanda,
           p.nombre AS proyecto_nombre,
           cl.nombre AS cliente_nombre,
           c.estado_general,
           c.precio_venta_usd,
           c.updated_at,
           (SELECT COUNT(*) FROM comanda_etapas e WHERE e.comanda_id = c.id) AS etapas_total,
           (SELECT COUNT(*) FROM comanda_etapas e WHERE e.comanda_id = c.id AND e.estado = 'completada') AS etapas_completadas,
           (SELECT COUNT(*) FROM comanda_checklist ck INNER JOIN comanda_etapas e ON e.id = ck.etapa_id WHERE e.comanda_id = c.id) AS checks_total,
           (SELECT COUNT(*) FROM comanda_checklist ck INNER JOIN comanda_etapas e ON e.id = ck.etapa_id WHERE e.comanda_id = c.id AND ck.completado = 1) AS checks_completados,
           COALESCE((SELECT SUM(cm.cantidad * cm.costo_unitario_snapshot) FROM comanda_materiales cm WHERE cm.comanda_id = c.id), 0) AS costo_materiales_usd
         FROM comandas c
         INNER JOIN proyectos p ON p.id = c.proyecto_id
         INNER JOIN clientes cl ON cl.id = c.cliente_id
         ORDER BY c.codigo_comanda DESC`,
      )
      .all();

    const itemRows = this.db
      .prepare<ItemBriefRow>(
        `SELECT comanda_id, producto, medida, cantidad
         FROM comanda_items
         ORDER BY id ASC`,
      )
      .all();

    const itemsByComanda = new Map<number, ItemBriefRow[]>();
    for (const item of itemRows) {
      const list = itemsByComanda.get(item.comanda_id) ?? [];
      list.push(item);
      itemsByComanda.set(item.comanda_id, list);
    }

    const porEmpleadoRows = this.db
      .prepare<EmpleadoMetricRow, [string]>(
        `SELECT
           emp.id AS empleado_id,
           emp.nombre,
           emp.usuario,
           r.codigo AS rol_codigo,
           r.nombre AS rol_nombre,
           emp.activo,
           (SELECT COUNT(*) FROM comanda_checklist ck WHERE ck.completado_por = emp.id AND ck.completado = 1) AS checks_completados,
           (SELECT COUNT(*) FROM comanda_etapas e WHERE e.rol_id = emp.rol_id) AS etapas_de_su_rol,
           (SELECT MAX(s.login_at) FROM sesiones_empleados s WHERE s.empleado_id = emp.id) AS ultimo_login_at,
           CASE WHEN EXISTS (
             SELECT 1 FROM sesiones_empleados s
             WHERE s.empleado_id = emp.id AND s.logout_at IS NULL AND s.expires_at > ?
           ) THEN 1 ELSE 0 END AS sesion_activa
         FROM empleados emp
         INNER JOIN roles r ON r.id = emp.rol_id
         ORDER BY r.id ASC, emp.nombre ASC`,
      )
      .all(nowIso);

    const porRolRows = this.db
      .prepare<RoleMetricRow>(
        `SELECT
           r.codigo AS rol_codigo,
           r.nombre AS rol_nombre,
           (SELECT COUNT(*) FROM comanda_etapas e WHERE e.rol_id = r.id) AS etapas_total,
           (SELECT COUNT(*) FROM comanda_etapas e WHERE e.rol_id = r.id AND e.estado = 'completada') AS etapas_completadas,
           (SELECT COUNT(*) FROM comanda_etapas e WHERE e.rol_id = r.id AND e.estado = 'en_proceso') AS etapas_en_proceso,
           (SELECT COUNT(*) FROM comanda_checklist ck INNER JOIN comanda_etapas e ON e.id = ck.etapa_id WHERE e.rol_id = r.id) AS checks_total,
           (SELECT COUNT(*) FROM comanda_checklist ck INNER JOIN comanda_etapas e ON e.id = ck.etapa_id WHERE e.rol_id = r.id AND ck.completado = 1) AS checks_completados
         FROM roles r
         ORDER BY r.id ASC`,
      )
      .all();

    const porComanda = porComandaRows.map((row) => {
      const progresoPct = computeComandaProgressPct(
        row.checks_total,
        row.checks_completados,
        row.etapas_total,
        row.etapas_completadas,
      );
      return {
        id: row.id,
        codigoComanda: row.codigo_comanda,
        proyectoNombre: row.proyecto_nombre,
        clienteNombre: row.cliente_nombre,
        estadoGeneral: row.estado_general,
        itemsResumen: buildItemsResumen(itemsByComanda.get(row.id) ?? []),
        progresoPct,
        etapasTotal: row.etapas_total,
        etapasCompletadas: row.etapas_completadas,
        checksTotal: row.checks_total,
        checksCompletados: row.checks_completados,
        costoMaterialesUsd: roundUsd(row.costo_materiales_usd),
        precioVentaUsd: row.precio_venta_usd,
        updatedAt: row.updated_at,
      };
    });

    const totalComandas = porComanda.length;
    const progresoPromedioPct =
      totalComandas > 0
        ? Math.round(porComanda.reduce((acc, c) => acc + c.progresoPct, 0) / totalComandas)
        : 0;

    return {
      resumen: {
        totalComandas,
        comandasEnProceso: porComanda.filter((c) => c.estadoGeneral === 'en_proceso').length,
        comandasCompletadas: porComanda.filter((c) => c.estadoGeneral === 'completada').length,
        comandasEntregadas: porComanda.filter((c) => c.estadoGeneral === 'entregada').length,
        progresoPromedioPct,
        totalEtapas: porComanda.reduce((acc, c) => acc + c.etapasTotal, 0),
        etapasCompletadas: porComanda.reduce((acc, c) => acc + c.etapasCompletadas, 0),
        totalChecks: porComanda.reduce((acc, c) => acc + c.checksTotal, 0),
        checksCompletados: porComanda.reduce((acc, c) => acc + c.checksCompletados, 0),
      },
      porComanda,
      porEmpleado: porEmpleadoRows.map((row) => ({
        empleadoId: row.empleado_id,
        nombre: row.nombre,
        usuario: row.usuario,
        rolCodigo: row.rol_codigo,
        rolNombre: row.rol_nombre,
        activo: row.activo === 1,
        checksCompletados: row.checks_completados,
        etapasDeSuRol: row.etapas_de_su_rol,
        ultimoLoginAt: row.ultimo_login_at,
        sesionActiva: row.sesion_activa === 1,
      })),
      porRol: porRolRows.map((row) => ({
        rolCodigo: row.rol_codigo,
        rolNombre: row.rol_nombre,
        etapasTotal: row.etapas_total,
        etapasCompletadas: row.etapas_completadas,
        etapasEnProceso: row.etapas_en_proceso,
        checksTotal: row.checks_total,
        checksCompletados: row.checks_completados,
        progresoPct: computeComandaProgressPct(
          row.checks_total,
          row.checks_completados,
          row.etapas_total,
          row.etapas_completadas,
        ),
      })),
    };
  }
}
