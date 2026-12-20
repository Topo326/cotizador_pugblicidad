import type { SqlDatabase } from '../db/database.js';
import type { ComandaPriority, ComandaStatus, ProgressMetrics, RoleCode } from '../types.js';

interface ComandaMetricRow {
  id: string;
  codigo: string;
  titulo: string;
  proyecto_nombre: string;
  cliente_nombre: string;
  estado: ComandaStatus;
  prioridad: ComandaPriority;
  progreso_pct: number;
  items_total: number;
  items_completados: number;
  items_en_progreso: number;
  precio_venta_usd: number;
}

interface WorkerMetricRow {
  trabajador_id: string;
  nombre: string;
  usuario: string;
  rol_codigo: RoleCode;
  rol_nombre: string;
  total_asignados: number;
  completados: number;
  en_progreso: number;
  pendientes: number;
}

interface RoleMetricRow {
  rol_codigo: RoleCode;
  rol_nombre: string;
  total_items: number;
  completados: number;
  en_progreso: number;
  pendientes: number;
}

export class MetricsRepository {
  constructor(private readonly db: SqlDatabase) {}

  getProgressMetrics(): ProgressMetrics {
    const porComandaRows = this.db
      .prepare<ComandaMetricRow>(
        `SELECT
           c.id,
           c.codigo,
           c.titulo,
           p.nombre AS proyecto_nombre,
           cl.nombre AS cliente_nombre,
           c.estado,
           c.prioridad,
           c.progreso_pct,
           c.precio_venta_usd,
           (SELECT COUNT(*) FROM comanda_items ci WHERE ci.comanda_id = c.id) AS items_total,
           (SELECT COUNT(*) FROM comanda_items ci WHERE ci.comanda_id = c.id AND ci.estado = 'completado') AS items_completados,
           (SELECT COUNT(*) FROM comanda_items ci WHERE ci.comanda_id = c.id AND ci.estado = 'en_progreso') AS items_en_progreso
         FROM comandas c
         INNER JOIN proyectos p ON p.id = c.proyecto_id
         INNER JOIN clientes cl ON cl.id = c.cliente_id
         ORDER BY c.codigo DESC`,
      )
      .all();

    const porTrabajadorRows = this.db
      .prepare<WorkerMetricRow>(
        `SELECT
           t.id AS trabajador_id,
           t.nombre,
           t.usuario,
           r.codigo AS rol_codigo,
           r.nombre AS rol_nombre,
           COUNT(ci.id) AS total_asignados,
           COALESCE(SUM(CASE WHEN ci.estado = 'completado' THEN 1 ELSE 0 END), 0) AS completados,
           COALESCE(SUM(CASE WHEN ci.estado = 'en_progreso' THEN 1 ELSE 0 END), 0) AS en_progreso,
           COALESCE(SUM(CASE WHEN ci.estado = 'pendiente' THEN 1 ELSE 0 END), 0) AS pendientes
         FROM trabajadores t
         INNER JOIN roles r ON r.id = t.rol_id
         LEFT JOIN comanda_items ci ON ci.trabajador_asignado_id = t.id
         WHERE t.activo = 1
         GROUP BY t.id, t.nombre, t.usuario, r.codigo, r.nombre, r.orden_flujo
         ORDER BY r.orden_flujo ASC, t.nombre ASC`,
      )
      .all();

    const porRolRows = this.db
      .prepare<RoleMetricRow>(
        `SELECT
           r.codigo AS rol_codigo,
           r.nombre AS rol_nombre,
           COUNT(ci.id) AS total_items,
           COALESCE(SUM(CASE WHEN ci.estado = 'completado' THEN 1 ELSE 0 END), 0) AS completados,
           COALESCE(SUM(CASE WHEN ci.estado = 'en_progreso' THEN 1 ELSE 0 END), 0) AS en_progreso,
           COALESCE(SUM(CASE WHEN ci.estado = 'pendiente' THEN 1 ELSE 0 END), 0) AS pendientes
         FROM roles r
         LEFT JOIN comanda_items ci ON ci.rol_id = r.id
         GROUP BY r.id, r.codigo, r.nombre, r.orden_flujo
         ORDER BY r.orden_flujo ASC`,
      )
      .all();

    const totalComandas = porComandaRows.length;
    const comandasEnProgreso = porComandaRows.filter((c) => c.estado === 'en_progreso').length;
    const comandasListas = porComandaRows.filter(
      (c) => c.estado === 'lista' || c.estado === 'entregada',
    ).length;
    const progresoPromedioPct =
      totalComandas > 0
        ? Math.round(
            porComandaRows.reduce((acc, c) => acc + c.progreso_pct, 0) / totalComandas,
          )
        : 0;
    const totalItems = porComandaRows.reduce((acc, c) => acc + c.items_total, 0);
    const itemsCompletados = porComandaRows.reduce(
      (acc, c) => acc + c.items_completados,
      0,
    );

    return {
      resumen: {
        totalComandas,
        comandasEnProgreso,
        comandasListas,
        progresoPromedioPct,
        totalItems,
        itemsCompletados,
      },
      porComanda: porComandaRows.map((row) => ({
        id: row.id,
        codigo: row.codigo,
        titulo: row.titulo,
        proyectoNombre: row.proyecto_nombre,
        clienteNombre: row.cliente_nombre,
        estado: row.estado,
        prioridad: row.prioridad,
        progresoPct: row.progreso_pct,
        itemsTotal: row.items_total,
        itemsCompletados: row.items_completados,
        itemsEnProgreso: row.items_en_progreso,
        precioVentaUsd: row.precio_venta_usd,
      })),
      porTrabajador: porTrabajadorRows.map((row) => ({
        trabajadorId: row.trabajador_id,
        nombre: row.nombre,
        usuario: row.usuario,
        rolCodigo: row.rol_codigo,
        rolNombre: row.rol_nombre,
        totalAsignados: row.total_asignados,
        completados: row.completados,
        enProgreso: row.en_progreso,
        pendientes: row.pendientes,
        progresoPct:
          row.total_asignados > 0
            ? Math.round((row.completados / row.total_asignados) * 100)
            : 0,
      })),
      porRol: porRolRows.map((row) => ({
        rolCodigo: row.rol_codigo,
        rolNombre: row.rol_nombre,
        totalItems: row.total_items,
        completados: row.completados,
        enProgreso: row.en_progreso,
        pendientes: row.pendientes,
        progresoPct:
          row.total_items > 0
            ? Math.round((row.completados / row.total_items) * 100)
            : 0,
      })),
    };
  }
}
