import { randomUUID } from 'node:crypto';
import type { SqlDatabase } from '../db/database.js';
import { badRequest, forbidden, notFound } from '../errors.js';
import type {
  AdjuntoRecord,
  AttachmentProvider,
  AttachmentType,
  AuditoriaRecord,
  AuthUser,
  ComandaDetail,
  ComandaItemRecord,
  ComandaMaterialRecord,
  ComandaPriority,
  ComandaStatus,
  ComandaSummary,
  ComandaTipoTrabajo,
  ItemStatus,
  PublicComandaAdjunto,
  PublicComandaItem,
  PublicComandaView,
  RoleCode,
} from '../types.js';
import { roundUsd, validateHttpUrl } from '../utils/validation.js';

interface ComandaRow {
  id: string;
  codigo: string;
  proyecto_id: string;
  proyecto_codigo: string;
  proyecto_nombre: string;
  cliente_id: string;
  cliente_nombre: string;
  titulo: string;
  tipo_trabajo: ComandaTipoTrabajo;
  estado: ComandaStatus;
  prioridad: ComandaPriority;
  especificacion_3d_json: string | null;
  resumen_publico: string | null;
  notas_internas: string | null;
  costo_directo_usd: number;
  margen_pct: number;
  precio_venta_usd: number;
  progreso_pct: number;
  items_total: number;
  items_completados: number;
  items_en_progreso: number;
  fecha_entrega_estimada: string | null;
  creado_por: string | null;
  creado_en: string;
  actualizado_en: string;
}

interface ComandaItemRow {
  id: string;
  comanda_id: string;
  orden: number;
  titulo: string;
  descripcion: string | null;
  rol_id: string;
  rol_codigo: RoleCode;
  rol_nombre: string;
  trabajador_asignado_id: string | null;
  trabajador_asignado_nombre: string | null;
  estado: ItemStatus;
  visible_cliente: number;
  actualizado_por: string | null;
  actualizado_por_nombre: string | null;
  completado_en: string | null;
  actualizado_en: string;
}

interface ComandaMaterialRow {
  id: string;
  comanda_id: string;
  material_id: string;
  material_nombre_snapshot: string;
  unidad_snapshot: string;
  cantidad: number;
  costo_unitario_snapshot_usd: number;
  subtotal_snapshot_usd: number;
  creado_en: string;
}

interface AdjuntoRow {
  id: string;
  proyecto_id: string | null;
  comanda_id: string | null;
  nombre: string;
  url: string;
  proveedor: AttachmentProvider;
  tipo: AttachmentType;
  visible_cliente: number;
  subido_por: string | null;
  subido_por_nombre: string | null;
  creado_en: string;
}

interface AuditoriaRow {
  id: string;
  comanda_id: string;
  item_id: string | null;
  actor_trabajador_id: string | null;
  actor_nombre: string | null;
  actor_rol_codigo: string;
  accion: string;
  estado_anterior: string | null;
  estado_nuevo: string | null;
  detalle: string | null;
  creado_en: string;
}

interface PublicComandaRow {
  id: string;
  codigo: string;
  titulo: string;
  proyecto_nombre: string;
  cliente_nombre: string;
  tipo_trabajo: ComandaTipoTrabajo;
  estado: ComandaStatus;
  prioridad: ComandaPriority;
  resumen_publico: string | null;
  especificacion_3d_json: string | null;
  progreso_pct: number;
  fecha_entrega_estimada: string | null;
  actualizado_en: string;
}

interface MaterialLookupRow {
  id: string;
  nombre: string;
  unidad: string;
  costo_unitario_usd: number;
}

interface RoleLookupRow {
  id: string;
  codigo: RoleCode;
}

export interface CreateComandaItemRepoInput {
  titulo: string;
  descripcion?: string | null;
  rolCodigo?: RoleCode;
  rolId?: string;
  trabajadorAsignadoId?: string | null;
  visibleCliente?: boolean;
}

export interface CreateComandaMaterialRepoInput {
  materialId: string;
  cantidad: number;
}

export interface CreateAdjuntoRepoInput {
  nombre: string;
  url: string;
  proveedor?: AttachmentProvider;
  tipo?: AttachmentType;
  visibleCliente?: boolean;
  proyectoId?: string | null;
}

export interface CreateComandaRepoInput {
  proyectoId: string;
  clienteId?: string;
  titulo: string;
  tipoTrabajo: ComandaTipoTrabajo;
  prioridad?: ComandaPriority;
  especificacion3dJson?: string | null;
  resumenPublico?: string | null;
  notasInternas?: string | null;
  costoDirectoUsd?: number;
  margenPct?: number;
  precioVentaUsd?: number;
  fechaEntregaEstimada?: string | null;
  items?: CreateComandaItemRepoInput[];
  materiales?: CreateComandaMaterialRepoInput[];
  adjuntos?: CreateAdjuntoRepoInput[];
}

function mapComandaSummary(row: ComandaRow, canSeeCosts: boolean): ComandaSummary {
  const summary: ComandaSummary = {
    id: row.id,
    codigo: row.codigo,
    proyectoId: row.proyecto_id,
    proyectoCodigo: row.proyecto_codigo,
    proyectoNombre: row.proyecto_nombre,
    clienteId: row.cliente_id,
    clienteNombre: row.cliente_nombre,
    titulo: row.titulo,
    tipoTrabajo: row.tipo_trabajo,
    estado: row.estado,
    prioridad: row.prioridad,
    resumenPublico: row.resumen_publico,
    progresoPct: row.progreso_pct,
    itemsTotal: row.items_total,
    itemsCompletados: row.items_completados,
    itemsEnProgreso: row.items_en_progreso,
    fechaEntregaEstimada: row.fecha_entrega_estimada,
    creadoPor: row.creado_por,
    creadoEn: row.creado_en,
    actualizadoEn: row.actualizado_en,
  };

  if (canSeeCosts) {
    summary.notasInternas = row.notas_internas;
    summary.costoDirectoUsd = row.costo_directo_usd;
    summary.margenPct = row.margen_pct;
    summary.precioVentaUsd = row.precio_venta_usd;
  }

  return summary;
}

function mapComandaItem(row: ComandaItemRow): ComandaItemRecord {
  return {
    id: row.id,
    comandaId: row.comanda_id,
    orden: row.orden,
    titulo: row.titulo,
    descripcion: row.descripcion,
    rolId: row.rol_id,
    rolCodigo: row.rol_codigo,
    rolNombre: row.rol_nombre,
    trabajadorAsignadoId: row.trabajador_asignado_id,
    trabajadorAsignadoNombre: row.trabajador_asignado_nombre,
    estado: row.estado,
    visibleCliente: row.visible_cliente === 1,
    actualizadoPor: row.actualizado_por,
    actualizadoPorNombre: row.actualizado_por_nombre,
    completadoEn: row.completado_en,
    actualizadoEn: row.actualizado_en,
  };
}

function mapComandaMaterial(
  row: ComandaMaterialRow,
  canSeeCosts: boolean,
): ComandaMaterialRecord {
  const rec: ComandaMaterialRecord = {
    id: row.id,
    comandaId: row.comanda_id,
    materialId: row.material_id,
    materialNombreSnapshot: row.material_nombre_snapshot,
    unidadSnapshot: row.unidad_snapshot,
    cantidad: row.cantidad,
    creadoEn: row.creado_en,
  };

  if (canSeeCosts) {
    rec.costoUnitarioSnapshotUsd = row.costo_unitario_snapshot_usd;
    rec.subtotalSnapshotUsd = row.subtotal_snapshot_usd;
  }

  return rec;
}

function mapAdjunto(row: AdjuntoRow): AdjuntoRecord {
  return {
    id: row.id,
    proyectoId: row.proyecto_id,
    comandaId: row.comanda_id,
    nombre: row.nombre,
    url: row.url,
    proveedor: row.proveedor,
    tipo: row.tipo,
    visibleCliente: row.visible_cliente === 1,
    subidoPor: row.subido_por,
    subidoPorNombre: row.subido_por_nombre,
    creadoEn: row.creado_en,
  };
}

function mapAuditoria(row: AuditoriaRow): AuditoriaRecord {
  return {
    id: row.id,
    comandaId: row.comanda_id,
    itemId: row.item_id,
    actorTrabajadorId: row.actor_trabajador_id,
    actorNombre: row.actor_nombre,
    actorRolCodigo: row.actor_rol_codigo,
    accion: row.accion,
    estadoAnterior: row.estado_anterior,
    estadoNuevo: row.estado_nuevo,
    detalle: row.detalle,
    creadoEn: row.creado_en,
  };
}

const COMANDA_SUMMARY_SELECT = `
  SELECT
    c.id,
    c.codigo,
    c.proyecto_id,
    p.codigo AS proyecto_codigo,
    p.nombre AS proyecto_nombre,
    c.cliente_id,
    cl.nombre AS cliente_nombre,
    c.titulo,
    c.tipo_trabajo,
    c.estado,
    c.prioridad,
    c.especificacion_3d_json,
    c.resumen_publico,
    c.notas_internas,
    c.costo_directo_usd,
    c.margen_pct,
    c.precio_venta_usd,
    c.progreso_pct,
    (SELECT COUNT(*) FROM comanda_items ci WHERE ci.comanda_id = c.id) AS items_total,
    (SELECT COUNT(*) FROM comanda_items ci WHERE ci.comanda_id = c.id AND ci.estado = 'completado') AS items_completados,
    (SELECT COUNT(*) FROM comanda_items ci WHERE ci.comanda_id = c.id AND ci.estado = 'en_progreso') AS items_en_progreso,
    c.fecha_entrega_estimada,
    c.creado_por,
    c.creado_en,
    c.actualizado_en
  FROM comandas c
  INNER JOIN proyectos p ON p.id = c.proyecto_id
  INNER JOIN clientes cl ON cl.id = c.cliente_id
`;

function computeComandaProgress(items: ReadonlyArray<{ estado: ItemStatus }>): {
  progresoPct: number;
  computedStatus: ComandaStatus;
} {
  if (items.length === 0) {
    return { progresoPct: 0, computedStatus: 'pendiente' };
  }
  const completados = items.filter((i) => i.estado === 'completado').length;
  const enProgreso = items.filter((i) => i.estado === 'en_progreso').length;
  const progresoPct = Math.round((completados / items.length) * 100);

  let computedStatus: ComandaStatus = 'pendiente';
  if (completados === items.length) {
    computedStatus = 'lista';
  } else if (completados > 0 || enProgreso > 0) {
    computedStatus = 'en_progreso';
  }

  return { progresoPct, computedStatus };
}

export class ComandaRepository {
  constructor(private readonly db: SqlDatabase) {}

  listComandas(user: AuthUser): ComandaSummary[] {
    const canSeeAll = user.esAdmin || user.puedeCrearComandas;
    const rows = canSeeAll
      ? this.db
          .prepare<ComandaRow>(
            `${COMANDA_SUMMARY_SELECT}
             ORDER BY c.actualizado_en DESC, c.codigo DESC`,
          )
          .all()
      : this.db
          .prepare<ComandaRow, [string, string]>(
            `${COMANDA_SUMMARY_SELECT}
             WHERE EXISTS (
               SELECT 1 FROM comanda_items ci
               WHERE ci.comanda_id = c.id
                 AND (ci.rol_id = ? OR ci.trabajador_asignado_id = ?)
             )
             ORDER BY c.actualizado_en DESC, c.codigo DESC`,
          )
          .all(user.rolId, user.id);

    return rows.map((row) => mapComandaSummary(row, user.puedeVerCostos));
  }

  getComandaDetail(id: string, user: AuthUser): ComandaDetail {
    const row = this.db
      .prepare<ComandaRow, [string]>(
        `${COMANDA_SUMMARY_SELECT}
         WHERE c.id = ?
         LIMIT 1`,
      )
      .get(id);

    if (!row) {
      throw notFound('Comanda no encontrada.');
    }

    const canSeeAll = user.esAdmin || user.puedeCrearComandas;
    if (!canSeeAll) {
      const hasAssignment = this.db
        .prepare<{ cnt: number }, [string, string, string]>(
          `SELECT COUNT(*) AS cnt FROM comanda_items
           WHERE comanda_id = ? AND (rol_id = ? OR trabajador_asignado_id = ?)`,
        )
        .get(id, user.rolId, user.id);

      if (!hasAssignment || hasAssignment.cnt === 0) {
        throw forbidden('No tienes etapas asignadas en esta comanda.');
      }
    }

    const itemRows = this.db
      .prepare<ComandaItemRow, [string]>(
        `SELECT
           ci.id, ci.comanda_id, ci.orden, ci.titulo, ci.descripcion,
           ci.rol_id, r.codigo AS rol_codigo, r.nombre AS rol_nombre,
           ci.trabajador_asignado_id, tw.nombre AS trabajador_asignado_nombre,
           ci.estado, ci.visible_cliente,
           ci.actualizado_por, tu.nombre AS actualizado_por_nombre,
           ci.completado_en, ci.actualizado_en
         FROM comanda_items ci
         INNER JOIN roles r ON r.id = ci.rol_id
         LEFT JOIN trabajadores tw ON tw.id = ci.trabajador_asignado_id
         LEFT JOIN trabajadores tu ON tu.id = ci.actualizado_por
         WHERE ci.comanda_id = ?
         ORDER BY ci.orden ASC`,
      )
      .all(id);

    const materialRows = this.db
      .prepare<ComandaMaterialRow, [string]>(
        `SELECT
           id, comanda_id, material_id, material_nombre_snapshot, unidad_snapshot,
           cantidad, costo_unitario_snapshot_usd, subtotal_snapshot_usd, creado_en
         FROM comanda_materiales
         WHERE comanda_id = ?
         ORDER BY creado_en ASC, id ASC`,
      )
      .all(id);

    const adjuntoRows = this.db
      .prepare<AdjuntoRow, [string, string]>(
        `SELECT
           a.id, a.proyecto_id, a.comanda_id, a.nombre, a.url, a.proveedor, a.tipo,
           a.visible_cliente, a.subido_por, t.nombre AS subido_por_nombre, a.creado_en
         FROM adjuntos a
         LEFT JOIN trabajadores t ON t.id = a.subido_por
         WHERE a.comanda_id = ? OR (a.proyecto_id = ? AND a.comanda_id IS NULL)
         ORDER BY a.creado_en ASC`,
      )
      .all(id, row.proyecto_id);

    const visibleAdjuntos = canSeeAll
      ? adjuntoRows
      : adjuntoRows.filter((adj) => adj.comanda_id === id || adj.visible_cliente === 1);

    const summary = mapComandaSummary(row, user.puedeVerCostos);

    return {
      ...summary,
      especificacion3dJson: row.especificacion_3d_json,
      items: itemRows.map(mapComandaItem),
      materiales: materialRows.map((m) => mapComandaMaterial(m, user.puedeVerCostos)),
      adjuntos: visibleAdjuntos.map(mapAdjunto),
    };
  }

  getPublicComandaByCodigo(codigo: string): PublicComandaView | null {
    const normalized = codigo.trim().toUpperCase();
    if (!normalized) return null;

    const row = this.db
      .prepare<PublicComandaRow, [string]>(
        `SELECT
           c.id,
           c.codigo,
           c.titulo,
           p.nombre AS proyecto_nombre,
           cl.nombre AS cliente_nombre,
           c.tipo_trabajo,
           c.estado,
           c.prioridad,
           c.resumen_publico,
           c.especificacion_3d_json,
           c.progreso_pct,
           c.fecha_entrega_estimada,
           c.actualizado_en
         FROM comandas c
         INNER JOIN proyectos p ON p.id = c.proyecto_id
         INNER JOIN clientes cl ON cl.id = c.cliente_id
         WHERE UPPER(TRIM(c.codigo)) = ?
         LIMIT 1`,
      )
      .get(normalized);

    if (!row) return null;

    const items = this.db
      .prepare<
        {
          id: string;
          orden: number;
          titulo: string;
          descripcion: string | null;
          rol_nombre: string;
          estado: ItemStatus;
          completado_en: string | null;
        },
        [string]
      >(
        `SELECT
           ci.id, ci.orden, ci.titulo, ci.descripcion,
           r.nombre AS rol_nombre, ci.estado, ci.completado_en
         FROM comanda_items ci
         INNER JOIN roles r ON r.id = ci.rol_id
         WHERE ci.comanda_id = ? AND ci.visible_cliente = 1
         ORDER BY ci.orden ASC`,
      )
      .all(row.id)
      .map(
        (item): PublicComandaItem => ({
          id: item.id,
          orden: item.orden,
          titulo: item.titulo,
          descripcion: item.descripcion,
          rolNombre: item.rol_nombre,
          estado: item.estado,
          completadoEn: item.completado_en,
        }),
      );

    const adjuntos = this.db
      .prepare<
        {
          id: string;
          nombre: string;
          url: string;
          proveedor: AttachmentProvider;
          tipo: AttachmentType;
          creado_en: string;
        },
        [string]
      >(
        `SELECT id, nombre, url, proveedor, tipo, creado_en
         FROM adjuntos
         WHERE comanda_id = ? AND visible_cliente = 1
         ORDER BY creado_en ASC`,
      )
      .all(row.id)
      .map(
        (adj): PublicComandaAdjunto => ({
          id: adj.id,
          nombre: adj.nombre,
          url: adj.url,
          proveedor: adj.proveedor,
          tipo: adj.tipo,
          creadoEn: adj.creado_en,
        }),
      );

    return {
      codigo: row.codigo,
      titulo: row.titulo,
      proyectoNombre: row.proyecto_nombre,
      clienteNombre: row.cliente_nombre,
      tipoTrabajo: row.tipo_trabajo,
      estado: row.estado,
      prioridad: row.prioridad,
      resumenPublico: row.resumen_publico,
      especificacion3dJson: row.especificacion_3d_json,
      progresoPct: row.progreso_pct,
      fechaEntregaEstimada: row.fecha_entrega_estimada,
      actualizadoEn: row.actualizado_en,
      items,
      adjuntos,
    };
  }

  private nextComandaCodigo(): string {
    const year = new Date().getUTCFullYear();
    const prefix = `CMD-${year}-`;
    const row = this.db
      .prepare<{ codigo: string }, [string]>(
        `SELECT codigo FROM comandas WHERE codigo LIKE ? ORDER BY codigo DESC LIMIT 1`,
      )
      .get(`${prefix}%`);

    let nextNum = 1;
    if (row) {
      const tail = Number.parseInt(row.codigo.slice(prefix.length), 10);
      if (Number.isFinite(tail)) nextNum = tail + 1;
    }
    return `${prefix}${String(nextNum).padStart(4, '0')}`;
  }

  private resolveRoleId(rolId?: string, rolCodigo?: RoleCode): string {
    if (rolId) {
      const row = this.db
        .prepare<RoleLookupRow, [string]>('SELECT id, codigo FROM roles WHERE id = ?')
        .get(rolId);
      if (!row) throw badRequest('El rol de etapa especificado no existe.');
      return row.id;
    }
    if (rolCodigo) {
      const row = this.db
        .prepare<RoleLookupRow, [string]>('SELECT id, codigo FROM roles WHERE codigo = ?')
        .get(rolCodigo);
      if (!row) throw badRequest(`El rol "${rolCodigo}" no existe.`);
      return row.id;
    }
    throw badRequest('Cada etapa debe especificar rolId o rolCodigo.');
  }

  createComanda(input: CreateComandaRepoInput, actor: AuthUser): ComandaDetail {
    const proyecto = this.db
      .prepare<{ id: string; cliente_id: string }, [string]>(
        'SELECT id, cliente_id FROM proyectos WHERE id = ?',
      )
      .get(input.proyectoId);

    if (!proyecto) {
      throw badRequest('El proyecto especificado no existe.');
    }

    const clienteId = input.clienteId ?? proyecto.cliente_id;
    const clienteExists = this.db
      .prepare<{ id: string }, [string]>('SELECT id FROM clientes WHERE id = ?')
      .get(clienteId);
    if (!clienteExists) {
      throw badRequest('El cliente especificado no existe.');
    }

    // Validate adjunto URLs before opening transaction
    const validatedAdjuntos = (input.adjuntos ?? []).map((adj) => ({
      ...adj,
      url: validateHttpUrl(adj.url),
    }));

    const tx = this.db.transaction(() => {
      const now = new Date().toISOString();
      const comandaId = randomUUID();
      const codigo = this.nextComandaCodigo();

      // Resolve material snapshots from live catalog
      const matSnapshots: Array<{
        materialId: string;
        nombre: string;
        unidad: string;
        cantidad: number;
        costoUnitario: number;
        subtotal: number;
      }> = [];

      for (const mInput of input.materiales ?? []) {
        if (!Number.isFinite(mInput.cantidad) || mInput.cantidad <= 0) {
          throw badRequest('La cantidad de cada material debe ser mayor que 0.');
        }
        const mat = this.db
          .prepare<MaterialLookupRow, [string]>(
            'SELECT id, nombre, unidad, costo_unitario_usd FROM materiales WHERE id = ?',
          )
          .get(mInput.materialId);
        if (!mat) {
          throw badRequest(`El material "${mInput.materialId}" no existe.`);
        }
        const subtotal = roundUsd(mInput.cantidad * mat.costo_unitario_usd);
        matSnapshots.push({
          materialId: mat.id,
          nombre: mat.nombre,
          unidad: mat.unidad,
          cantidad: mInput.cantidad,
          costoUnitario: mat.costo_unitario_usd,
          subtotal,
        });
      }

      const materialsCost = roundUsd(
        matSnapshots.reduce((acc, m) => acc + m.subtotal, 0),
      );

      let costoDirectoUsd = materialsCost;
      let margenPct = 0;
      let precioVentaUsd = materialsCost;

      if (actor.esAdmin) {
        if (input.costoDirectoUsd !== undefined) {
          costoDirectoUsd = roundUsd(Math.max(0, input.costoDirectoUsd));
        }
        if (input.margenPct !== undefined) {
          margenPct = roundUsd(Math.max(0, input.margenPct));
        }
        if (input.precioVentaUsd !== undefined) {
          precioVentaUsd = roundUsd(Math.max(0, input.precioVentaUsd));
        } else {
          precioVentaUsd = roundUsd(costoDirectoUsd * (1 + margenPct / 100));
        }
      } else if (matSnapshots.length > 0) {
        margenPct = 45;
        precioVentaUsd = roundUsd(costoDirectoUsd * 1.45);
      }

      const itemsInput = input.items ?? [];
      const resolvedItems = itemsInput.map((item, idx) => {
        const rolId = this.resolveRoleId(item.rolId, item.rolCodigo);
        if (item.trabajadorAsignadoId) {
          const workerExists = this.db
            .prepare<{ id: string }, [string]>(
              'SELECT id FROM trabajadores WHERE id = ?',
            )
            .get(item.trabajadorAsignadoId);
          if (!workerExists) {
            throw badRequest(
              `El trabajador asignado "${item.trabajadorAsignadoId}" no existe.`,
            );
          }
        }
        return {
          id: randomUUID(),
          orden: idx + 1,
          titulo: item.titulo.trim(),
          descripcion: item.descripcion ?? null,
          rolId,
          trabajadorAsignadoId: item.trabajadorAsignadoId ?? null,
          visibleCliente: item.visibleCliente === false ? 0 : 1,
        };
      });

      const { progresoPct, computedStatus } = computeComandaProgress(
        resolvedItems.map(() => ({ estado: 'pendiente' as const })),
      );

      this.db
        .prepare(
          `INSERT INTO comandas (
            id, codigo, proyecto_id, cliente_id, titulo, tipo_trabajo, estado, prioridad,
            especificacion_3d_json, resumen_publico, notas_internas,
            costo_directo_usd, margen_pct, precio_venta_usd, progreso_pct,
            fecha_entrega_estimada, creado_por, creado_en, actualizado_en
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          comandaId,
          codigo,
          input.proyectoId,
          clienteId,
          input.titulo.trim(),
          input.tipoTrabajo,
          computedStatus,
          input.prioridad ?? 'normal',
          input.especificacion3dJson ?? null,
          input.resumenPublico ?? null,
          input.notasInternas ?? null,
          costoDirectoUsd,
          margenPct,
          precioVentaUsd,
          progresoPct,
          input.fechaEntregaEstimada ?? null,
          actor.id,
          now,
          now,
        );

      const insertMat = this.db.prepare(
        `INSERT INTO comanda_materiales (
          id, comanda_id, material_id, material_nombre_snapshot, unidad_snapshot,
          cantidad, costo_unitario_snapshot_usd, subtotal_snapshot_usd, creado_en
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const m of matSnapshots) {
        insertMat.run(
          randomUUID(),
          comandaId,
          m.materialId,
          m.nombre,
          m.unidad,
          m.cantidad,
          m.costoUnitario,
          m.subtotal,
          now,
        );
      }

      const insertItem = this.db.prepare(
        `INSERT INTO comanda_items (
          id, comanda_id, orden, titulo, descripcion, rol_id, trabajador_asignado_id,
          estado, visible_cliente, actualizado_por, completado_en, actualizado_en
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pendiente', ?, NULL, NULL, ?)`,
      );
      for (const item of resolvedItems) {
        insertItem.run(
          item.id,
          comandaId,
          item.orden,
          item.titulo,
          item.descripcion,
          item.rolId,
          item.trabajadorAsignadoId,
          item.visibleCliente,
          now,
        );
      }

      const insertAdj = this.db.prepare(
        `INSERT INTO adjuntos (
          id, proyecto_id, comanda_id, nombre, url, proveedor, tipo,
          visible_cliente, subido_por, creado_en
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const adj of validatedAdjuntos) {
        insertAdj.run(
          randomUUID(),
          adj.proyectoId ?? input.proyectoId,
          comandaId,
          adj.nombre.trim(),
          adj.url,
          adj.proveedor ?? 'google_drive',
          adj.tipo ?? 'arte',
          adj.visibleCliente ? 1 : 0,
          actor.id,
          now,
        );
      }

      this.db
        .prepare(
          `INSERT INTO auditoria_comandas (
            id, comanda_id, item_id, actor_trabajador_id, actor_rol_codigo,
            accion, estado_anterior, estado_nuevo, detalle, creado_en
          ) VALUES (?, ?, NULL, ?, ?, 'comanda_creada', NULL, ?, ?, ?)`,
        )
        .run(
          randomUUID(),
          comandaId,
          actor.id,
          actor.rolCodigo,
          computedStatus,
          `Comanda ${codigo} creada con ${resolvedItems.length} etapa(s) y ${matSnapshots.length} material(es).`,
          now,
        );

      return comandaId;
    });

    const newId = tx();
    return this.getComandaDetail(newId, actor);
  }

  updateComandaItemEstado(
    comandaId: string,
    itemId: string,
    nuevoEstado: ItemStatus,
    actor: AuthUser,
    nota?: string,
  ): ComandaDetail {
    const tx = this.db.transaction(() => {
      const comanda = this.db
        .prepare<{ id: string; estado: ComandaStatus }, [string]>(
          'SELECT id, estado FROM comandas WHERE id = ?',
        )
        .get(comandaId);

      if (!comanda) {
        throw notFound('Comanda no encontrada.');
      }

      const item = this.db
        .prepare<
          {
            id: string;
            titulo: string;
            rol_id: string;
            trabajador_asignado_id: string | null;
            estado: ItemStatus;
          },
          [string, string]
        >(
          `SELECT id, titulo, rol_id, trabajador_asignado_id, estado
           FROM comanda_items
           WHERE id = ? AND comanda_id = ?`,
        )
        .get(itemId, comandaId);

      if (!item) {
        throw notFound('Etapa de comanda no encontrada.');
      }

      const allowed =
        actor.esAdmin ||
        item.rol_id === actor.rolId ||
        item.trabajador_asignado_id === actor.id;

      if (!allowed) {
        throw forbidden('No puedes actualizar una etapa asignada a otro rol o trabajador.');
      }

      const now = new Date().toISOString();
      const completadoEn = nuevoEstado === 'completado' ? now : null;

      this.db
        .prepare(
          `UPDATE comanda_items
           SET estado = ?, actualizado_por = ?, completado_en = ?, actualizado_en = ?
           WHERE id = ? AND comanda_id = ?`,
        )
        .run(nuevoEstado, actor.id, completadoEn, now, itemId, comandaId);

      const allItems = this.db
        .prepare<{ estado: ItemStatus }, [string]>(
          'SELECT estado FROM comanda_items WHERE comanda_id = ?',
        )
        .all(comandaId);

      const { progresoPct, computedStatus } = computeComandaProgress(allItems);
      const nextComandaEstado: ComandaStatus =
        comanda.estado === 'entregada' || comanda.estado === 'cancelada'
          ? comanda.estado
          : computedStatus;

      this.db
        .prepare(
          `UPDATE comandas
           SET progreso_pct = ?, estado = ?, actualizado_en = ?
           WHERE id = ?`,
        )
        .run(progresoPct, nextComandaEstado, now, comandaId);

      const detalleBase = `Etapa "${item.titulo}" actualizada a ${nuevoEstado} (${progresoPct}%).`;
      const detalle = nota && nota.trim().length > 0 ? `${detalleBase} ${nota.trim()}` : detalleBase;

      this.db
        .prepare(
          `INSERT INTO auditoria_comandas (
            id, comanda_id, item_id, actor_trabajador_id, actor_rol_codigo,
            accion, estado_anterior, estado_nuevo, detalle, creado_en
          ) VALUES (?, ?, ?, ?, ?, 'item_estado_actualizado', ?, ?, ?, ?)`,
        )
        .run(
          randomUUID(),
          comandaId,
          itemId,
          actor.id,
          actor.rolCodigo,
          item.estado,
          nuevoEstado,
          detalle,
          now,
        );
    });

    tx();
    return this.getComandaDetail(comandaId, actor);
  }

  addAdjunto(
    comandaId: string,
    input: CreateAdjuntoRepoInput,
    actor: AuthUser,
  ): AdjuntoRecord {
    const comanda = this.db
      .prepare<{ id: string; proyecto_id: string }, [string]>(
        'SELECT id, proyecto_id FROM comandas WHERE id = ?',
      )
      .get(comandaId);

    if (!comanda) {
      throw notFound('Comanda no encontrada.');
    }

    const canSeeAll = actor.esAdmin || actor.puedeCrearComandas;
    if (!canSeeAll) {
      const hasAssignment = this.db
        .prepare<{ cnt: number }, [string, string, string]>(
          `SELECT COUNT(*) AS cnt FROM comanda_items
           WHERE comanda_id = ? AND (rol_id = ? OR trabajador_asignado_id = ?)`,
        )
        .get(comandaId, actor.rolId, actor.id);

      if (!hasAssignment || hasAssignment.cnt === 0) {
        throw forbidden('No tienes etapas asignadas en esta comanda.');
      }
    }

    const validUrl = validateHttpUrl(input.url);
    const id = randomUUID();
    const now = new Date().toISOString();

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO adjuntos (
            id, proyecto_id, comanda_id, nombre, url, proveedor, tipo,
            visible_cliente, subido_por, creado_en
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          input.proyectoId ?? comanda.proyecto_id,
          comandaId,
          input.nombre.trim(),
          validUrl,
          input.proveedor ?? 'google_drive',
          input.tipo ?? 'arte',
          input.visibleCliente ? 1 : 0,
          actor.id,
          now,
        );

      this.db
        .prepare(
          `INSERT INTO auditoria_comandas (
            id, comanda_id, item_id, actor_trabajador_id, actor_rol_codigo,
            accion, estado_anterior, estado_nuevo, detalle, creado_en
          ) VALUES (?, ?, NULL, ?, ?, 'adjunto_agregado', NULL, NULL, ?, ?)`,
        )
        .run(
          randomUUID(),
          comandaId,
          actor.id,
          actor.rolCodigo,
          `Adjunto agregado: "${input.nombre.trim()}" (${input.tipo ?? 'arte'}).`,
          now,
        );
    });

    tx();

    const row = this.db
      .prepare<AdjuntoRow, [string]>(
        `SELECT a.id, a.proyecto_id, a.comanda_id, a.nombre, a.url, a.proveedor, a.tipo,
                a.visible_cliente, a.subido_por, t.nombre AS subido_por_nombre, a.creado_en
         FROM adjuntos a
         LEFT JOIN trabajadores t ON t.id = a.subido_por
         WHERE a.id = ?`,
      )
      .get(id)!;

    return mapAdjunto(row);
  }

  listAuditoria(comandaId: string): AuditoriaRecord[] {
    const exists = this.db
      .prepare<{ id: string }, [string]>('SELECT id FROM comandas WHERE id = ?')
      .get(comandaId);

    if (!exists) {
      throw notFound('Comanda no encontrada.');
    }

    const rows = this.db
      .prepare<AuditoriaRow, [string]>(
        `SELECT
           a.id, a.comanda_id, a.item_id, a.actor_trabajador_id,
           t.nombre AS actor_nombre, a.actor_rol_codigo,
           a.accion, a.estado_anterior, a.estado_nuevo, a.detalle, a.creado_en
         FROM auditoria_comandas a
         LEFT JOIN trabajadores t ON t.id = a.actor_trabajador_id
         WHERE a.comanda_id = ?
         ORDER BY a.creado_en DESC, a.rowid DESC`,
      )
      .all(comandaId);

    return rows.map(mapAuditoria);
  }
}
