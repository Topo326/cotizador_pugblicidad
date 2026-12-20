import { randomBytes } from 'node:crypto';
import type { SqlDatabase } from '../db/database.js';
import { badRequest, forbidden, notFound } from '../errors.js';
import type {
  AdjuntoRecord,
  AdjuntoTipo,
  AuthUser,
  ComandaChecklistItem,
  ComandaDetail,
  ComandaEstadoGeneral,
  ComandaEtapaRecord,
  ComandaMaterialRecord,
  ComandaProductItem,
  ComandaSummary,
  EtapaEstado,
  PublicComandaAdjunto,
  PublicComandaEtapa,
  PublicComandaProductItem,
  PublicComandaView,
  RoleCode,
} from '../types.js';
import { roundUsd, validateHttpUrl } from '../utils/validation.js';

interface ComandaRow {
  id: number;
  codigo_comanda: string;
  proyecto_id: number;
  proyecto_nombre: string;
  cliente_id: number;
  cliente_nombre: string;
  estado_general: ComandaEstadoGeneral;
  notas_internas: string | null;
  especificacion_3d_json: string | null;
  margen_pct: number;
  precio_venta_usd: number;
  created_at: string;
  updated_at: string;
  etapas_total: number;
  etapas_completadas: number;
  checks_total: number;
  checks_completados: number;
  costo_materiales_usd: number;
}

interface ProductItemRow {
  id: number;
  comanda_id: number;
  producto: string;
  medida: string | null;
  cantidad: number;
  especificaciones: string | null;
}

interface EtapaRow {
  id: number;
  comanda_id: number;
  rol_id: number;
  rol_codigo: RoleCode;
  rol_nombre: string;
  nombre_etapa: string;
  orden: number;
  estado: EtapaEstado;
  iniciada_at: string | null;
  completada_at: string | null;
}

interface ChecklistRow {
  id: number;
  etapa_id: number;
  descripcion: string;
  completado: number;
  completado_por: number | null;
  completado_por_nombre: string | null;
  completado_at: string | null;
}

interface ComandaMaterialRow {
  id: number;
  comanda_id: number;
  material_id: number;
  material_nombre: string;
  unidad: string;
  cantidad: number;
  costo_unitario_snapshot: number;
}

interface AdjuntoRow {
  id: number;
  comanda_id: number;
  nombre_archivo: string;
  url_externa: string;
  tipo: AdjuntoTipo;
  subido_por: number | null;
  subido_por_nombre: string | null;
  created_at: string;
}

interface PublicComandaRow {
  id: number;
  codigo_comanda: string;
  estado_general: ComandaEstadoGeneral;
  proyecto_nombre: string;
  cliente_nombre: string;
  especificacion_3d_json: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateComandaProductItemRepoInput {
  producto: string;
  medida?: string | null;
  cantidad?: number;
  especificaciones?: string | null;
}

export interface CreateComandaEtapaRepoInput {
  rolId?: number;
  rolCodigo?: RoleCode;
  nombreEtapa: string;
  orden?: number;
  checklist?: string[];
}

export interface CreateComandaMaterialRepoInput {
  materialId: number;
  cantidad: number;
}

export interface CreateAdjuntoRepoInput {
  nombreArchivo: string;
  urlExterna: string;
  tipo: AdjuntoTipo;
}

export interface CreateComandaRepoInput {
  proyectoId: number;
  clienteId?: number;
  notasInternas?: string | null;
  especificacion3dJson?: string | null;
  margenPct?: number;
  precioVentaUsd?: number;
  items?: CreateComandaProductItemRepoInput[];
  etapas?: CreateComandaEtapaRepoInput[];
  materiales?: CreateComandaMaterialRepoInput[];
  adjuntos?: CreateAdjuntoRepoInput[];
}

const COMANDA_SUMMARY_SELECT = `
  SELECT
    c.id,
    c.codigo_comanda,
    c.proyecto_id,
    p.nombre AS proyecto_nombre,
    c.cliente_id,
    cl.nombre AS cliente_nombre,
    c.estado_general,
    c.notas_internas,
    c.especificacion_3d_json,
    c.margen_pct,
    c.precio_venta_usd,
    c.created_at,
    c.updated_at,
    (SELECT COUNT(*) FROM comanda_etapas e WHERE e.comanda_id = c.id) AS etapas_total,
    (SELECT COUNT(*) FROM comanda_etapas e WHERE e.comanda_id = c.id AND e.estado = 'completada') AS etapas_completadas,
    (SELECT COUNT(*) FROM comanda_checklist ck INNER JOIN comanda_etapas e ON e.id = ck.etapa_id WHERE e.comanda_id = c.id) AS checks_total,
    (SELECT COUNT(*) FROM comanda_checklist ck INNER JOIN comanda_etapas e ON e.id = ck.etapa_id WHERE e.comanda_id = c.id AND ck.completado = 1) AS checks_completados,
    COALESCE((SELECT SUM(cm.cantidad * cm.costo_unitario_snapshot) FROM comanda_materiales cm WHERE cm.comanda_id = c.id), 0) AS costo_materiales_usd
  FROM comandas c
  INNER JOIN proyectos p ON p.id = c.proyecto_id
  INNER JOIN clientes cl ON cl.id = c.cliente_id
`;

export function computeComandaProgressPct(
  checksTotal: number,
  checksCompletados: number,
  etapasTotal: number,
  etapasCompletadas: number,
): number {
  if (checksTotal > 0) {
    return Math.round((checksCompletados / checksTotal) * 100);
  }
  if (etapasTotal > 0) {
    return Math.round((etapasCompletadas / etapasTotal) * 100);
  }
  return 0;
}

const COMANDA_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const COMANDA_CODE_LENGTH = 6;

export function generateComandaCodeCandidate(): string {
  const bytes = randomBytes(COMANDA_CODE_LENGTH);
  let suffix = '';
  for (let i = 0; i < COMANDA_CODE_LENGTH; i += 1) {
    suffix += COMANDA_CODE_ALPHABET[bytes[i]! % COMANDA_CODE_ALPHABET.length];
  }
  return `PUG-${suffix}`;
}

export function maskClientName(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'Cliente***';
  const parts = cleaned.split(' ');
  if (parts.length >= 2) {
    return `${parts[0]} ${parts[1]!.charAt(0)}***`;
  }
  const word = parts[0]!;
  if (word.length <= 2) {
    return `${word.charAt(0)}***`;
  }
  return `${word.slice(0, 4)}***`;
}

export function buildItemsResumen(items: ReadonlyArray<{ producto: string; medida: string | null; cantidad: number }>): string {
  return items
    .map((item) => {
      const medida = item.medida ? ` (${item.medida})` : '';
      return `${item.cantidad}x ${item.producto}${medida}`;
    })
    .join(', ');
}

function mapComandaSummary(
  row: ComandaRow,
  itemsResumen: string,
  canSeeCosts: boolean,
): ComandaSummary {
  const progresoPct = computeComandaProgressPct(
    row.checks_total,
    row.checks_completados,
    row.etapas_total,
    row.etapas_completadas,
  );

  const summary: ComandaSummary = {
    id: row.id,
    codigoComanda: row.codigo_comanda,
    proyectoId: row.proyecto_id,
    proyectoNombre: row.proyecto_nombre,
    clienteId: row.cliente_id,
    clienteNombre: row.cliente_nombre,
    estadoGeneral: row.estado_general,
    // notas_internas: visible para taller/admin, NUNCA al cliente público
    notasInternas: row.notas_internas,
    itemsResumen,
    progresoPct,
    etapasTotal: row.etapas_total,
    etapasCompletadas: row.etapas_completadas,
    checksTotal: row.checks_total,
    checksCompletados: row.checks_completados,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (canSeeCosts) {
    summary.costoMaterialesUsd = roundUsd(row.costo_materiales_usd);
    summary.margenPct = row.margen_pct;
    summary.precioVentaUsd = row.precio_venta_usd;
  }

  return summary;
}

export class ComandaRepository {
  constructor(private readonly db: SqlDatabase) {}

  private loadItemsResumenMap(comandaIds: number[]): Map<number, string> {
    const map = new Map<number, string>();
    if (comandaIds.length === 0) return map;

    const placeholders = comandaIds.map(() => '?').join(', ');
    const rows = this.db
      .prepare<ProductItemRow, number[]>(
        `SELECT id, comanda_id, producto, medida, cantidad, especificaciones
         FROM comanda_items
         WHERE comanda_id IN (${placeholders})
         ORDER BY id ASC`,
      )
      .all(...comandaIds);

    const grouped = new Map<number, ProductItemRow[]>();
    for (const row of rows) {
      const list = grouped.get(row.comanda_id) ?? [];
      list.push(row);
      grouped.set(row.comanda_id, list);
    }

    for (const [id, list] of grouped.entries()) {
      map.set(id, buildItemsResumen(list));
    }
    return map;
  }

  private assertEmployeeHasAccess(comandaId: number, user: AuthUser): void {
    if (user.esAdmin || user.puedeCrearComandas) return;
    const assigned = this.db
      .prepare<{ cnt: number }, [number, number]>(
        `SELECT COUNT(*) AS cnt
         FROM comanda_etapas
         WHERE comanda_id = ? AND rol_id = ?`,
      )
      .get(comandaId, user.rolId);
    if (!assigned || assigned.cnt === 0) {
      throw forbidden('No tienes etapas asignadas en esta comanda.');
    }
  }

  listComandas(user: AuthUser): ComandaSummary[] {
    const canSeeAll = user.esAdmin || user.puedeCrearComandas;
    const rows = canSeeAll
      ? this.db
          .prepare<ComandaRow>(
            `${COMANDA_SUMMARY_SELECT}
             ORDER BY c.updated_at DESC, c.id DESC`,
          )
          .all()
      : this.db
          .prepare<ComandaRow, [number]>(
            `${COMANDA_SUMMARY_SELECT}
             WHERE EXISTS (
               SELECT 1 FROM comanda_etapas e
               WHERE e.comanda_id = c.id AND e.rol_id = ?
             )
             ORDER BY c.updated_at DESC, c.id DESC`,
          )
          .all(user.rolId);

    const resumenMap = this.loadItemsResumenMap(rows.map((r) => r.id));
    return rows.map((row) =>
      mapComandaSummary(row, resumenMap.get(row.id) ?? '', user.puedeVerCostos),
    );
  }

  getComandaDetail(id: number, user: AuthUser): ComandaDetail {
    const row = this.db
      .prepare<ComandaRow, [number]>(
        `${COMANDA_SUMMARY_SELECT}
         WHERE c.id = ?
         LIMIT 1`,
      )
      .get(id);

    if (!row) {
      throw notFound('Comanda no encontrada.');
    }

    this.assertEmployeeHasAccess(id, user);

    const items = this.db
      .prepare<ProductItemRow, [number]>(
        `SELECT id, comanda_id, producto, medida, cantidad, especificaciones
         FROM comanda_items
         WHERE comanda_id = ?
         ORDER BY id ASC`,
      )
      .all(id)
      .map(
        (item): ComandaProductItem => ({
          id: item.id,
          comandaId: item.comanda_id,
          producto: item.producto,
          medida: item.medida,
          cantidad: item.cantidad,
          especificaciones: item.especificaciones,
        }),
      );

    const etapaRows = this.db
      .prepare<EtapaRow, [number]>(
        `SELECT
           e.id, e.comanda_id, e.rol_id,
           r.codigo AS rol_codigo, r.nombre AS rol_nombre,
           e.nombre_etapa, e.orden, e.estado, e.iniciada_at, e.completada_at
         FROM comanda_etapas e
         INNER JOIN roles r ON r.id = e.rol_id
         WHERE e.comanda_id = ?
         ORDER BY e.orden ASC, e.id ASC`,
      )
      .all(id);

    const checkRows = this.db
      .prepare<ChecklistRow, [number]>(
        `SELECT
           ck.id, ck.etapa_id, ck.descripcion, ck.completado,
           ck.completado_por, emp.nombre AS completado_por_nombre,
           ck.completado_at
         FROM comanda_checklist ck
         INNER JOIN comanda_etapas e ON e.id = ck.etapa_id
         LEFT JOIN empleados emp ON emp.id = ck.completado_por
         WHERE e.comanda_id = ?
         ORDER BY ck.id ASC`,
      )
      .all(id);

    const checksByEtapa = new Map<number, ComandaChecklistItem[]>();
    for (const ck of checkRows) {
      const list = checksByEtapa.get(ck.etapa_id) ?? [];
      list.push({
        id: ck.id,
        etapaId: ck.etapa_id,
        descripcion: ck.descripcion,
        completado: ck.completado === 1,
        completadoPor: ck.completado_por,
        completadoPorNombre: ck.completado_por_nombre,
        completadoAt: ck.completado_at,
      });
      checksByEtapa.set(ck.etapa_id, list);
    }

    const etapas: ComandaEtapaRecord[] = etapaRows.map((e) => {
      const checklist = checksByEtapa.get(e.id) ?? [];
      return {
        id: e.id,
        comandaId: e.comanda_id,
        rolId: e.rol_id,
        rolCodigo: e.rol_codigo,
        rolNombre: e.rol_nombre,
        nombreEtapa: e.nombre_etapa,
        orden: e.orden,
        estado: e.estado,
        iniciadaAt: e.iniciada_at,
        completadaAt: e.completada_at,
        checksTotal: checklist.length,
        checksCompletados: checklist.filter((c) => c.completado).length,
        checklist,
      };
    });

    const materiales: ComandaMaterialRecord[] = this.db
      .prepare<ComandaMaterialRow, [number]>(
        `SELECT
           cm.id, cm.comanda_id, cm.material_id,
           m.nombre AS material_nombre, m.unidad,
           cm.cantidad, cm.costo_unitario_snapshot
         FROM comanda_materiales cm
         INNER JOIN materiales m ON m.id = cm.material_id
         WHERE cm.comanda_id = ?
         ORDER BY cm.id ASC`,
      )
      .all(id)
      .map((mat) => {
        const rec: ComandaMaterialRecord = {
          id: mat.id,
          comandaId: mat.comanda_id,
          materialId: mat.material_id,
          materialNombre: mat.material_nombre,
          unidad: mat.unidad,
          cantidad: mat.cantidad,
        };
        if (user.puedeVerCostos) {
          rec.costoUnitarioSnapshot = mat.costo_unitario_snapshot;
          rec.subtotalSnapshot = roundUsd(mat.cantidad * mat.costo_unitario_snapshot);
        }
        return rec;
      });

    const canSeeComprobantes = user.esAdmin || user.puedeCrearComandas;
    const adjuntos: AdjuntoRecord[] = this.db
      .prepare<AdjuntoRow, [number]>(
        `SELECT
           a.id, a.comanda_id, a.nombre_archivo, a.url_externa, a.tipo,
           a.subido_por, emp.nombre AS subido_por_nombre, a.created_at
         FROM adjuntos a
         LEFT JOIN empleados emp ON emp.id = a.subido_por
         WHERE a.comanda_id = ?
         ORDER BY a.created_at ASC, a.id ASC`,
      )
      .all(id)
      .filter((adj) => canSeeComprobantes || adj.tipo !== 'comprobante')
      .map((adj) => ({
        id: adj.id,
        comandaId: adj.comanda_id,
        nombreArchivo: adj.nombre_archivo,
        urlExterna: adj.url_externa,
        tipo: adj.tipo,
        subidoPor: adj.subido_por,
        subidoPorNombre: adj.subido_por_nombre,
        createdAt: adj.created_at,
      }));

    const summary = mapComandaSummary(row, buildItemsResumen(items), user.puedeVerCostos);

    return {
      ...summary,
      especificacion3dJson: row.especificacion_3d_json,
      items,
      etapas,
      materiales,
      adjuntos,
    };
  }

  getPublicComandaByCodigo(codigo: string): PublicComandaView | null {
    const normalized = codigo.trim().toUpperCase();
    if (!normalized) return null;

    const row = this.db
      .prepare<PublicComandaRow, [string]>(
        `SELECT
           c.id,
           c.codigo_comanda,
           c.estado_general,
           p.nombre AS proyecto_nombre,
           cl.nombre AS cliente_nombre,
           c.especificacion_3d_json,
           c.created_at,
           c.updated_at
         FROM comandas c
         INNER JOIN proyectos p ON p.id = c.proyecto_id
         INNER JOIN clientes cl ON cl.id = c.cliente_id
         WHERE UPPER(TRIM(c.codigo_comanda)) = ?
         LIMIT 1`,
      )
      .get(normalized);

    if (!row) return null;

    const items: PublicComandaProductItem[] = this.db
      .prepare<
        {
          id: number;
          producto: string;
          medida: string | null;
          cantidad: number;
          especificaciones: string | null;
        },
        [number]
      >(
        `SELECT id, producto, medida, cantidad, especificaciones
         FROM comanda_items
         WHERE comanda_id = ?
         ORDER BY id ASC`,
      )
      .all(row.id)
      .map((item) => ({
        id: item.id,
        producto: item.producto,
        medida: item.medida,
        cantidad: item.cantidad,
        especificaciones: item.especificaciones,
      }));

    const etapaRows = this.db
      .prepare<
        {
          id: number;
          orden: number;
          nombre_etapa: string;
          estado: EtapaEstado;
          iniciada_at: string | null;
          completada_at: string | null;
        },
        [number]
      >(
        `SELECT id, orden, nombre_etapa, estado, iniciada_at, completada_at
         FROM comanda_etapas
         WHERE comanda_id = ?
         ORDER BY orden ASC, id ASC`,
      )
      .all(row.id);

    const checkRows = this.db
      .prepare<
        {
          etapa_id: number;
          descripcion: string;
          completado: number;
          completado_at: string | null;
        },
        [number]
      >(
        `SELECT ck.etapa_id, ck.descripcion, ck.completado, ck.completado_at
         FROM comanda_checklist ck
         INNER JOIN comanda_etapas e ON e.id = ck.etapa_id
         WHERE e.comanda_id = ?
         ORDER BY ck.id ASC`,
      )
      .all(row.id);

    const checksByEtapa = new Map<
      number,
      Array<{ descripcion: string; completado: boolean; completadoAt: string | null }>
    >();
    let totalChecks = 0;
    let totalChecksDone = 0;

    for (const ck of checkRows) {
      totalChecks += 1;
      const done = ck.completado === 1;
      if (done) totalChecksDone += 1;
      const list = checksByEtapa.get(ck.etapa_id) ?? [];
      list.push({
        descripcion: ck.descripcion,
        completado: done,
        completadoAt: ck.completado_at,
      });
      checksByEtapa.set(ck.etapa_id, list);
    }

    const etapas: PublicComandaEtapa[] = etapaRows.map((e) => {
      const checklist = checksByEtapa.get(e.id) ?? [];
      return {
        id: e.id,
        orden: e.orden,
        nombreEtapa: e.nombre_etapa,
        estado: e.estado,
        iniciadaAt: e.iniciada_at,
        completadaAt: e.completada_at,
        checksTotal: checklist.length,
        checksCompletados: checklist.filter((c) => c.completado).length,
        checklist,
      };
    });

    const adjuntos: PublicComandaAdjunto[] = this.db
      .prepare<
        {
          nombre_archivo: string;
          url_externa: string;
          tipo: 'diseno' | 'referencia';
          created_at: string;
        },
        [number]
      >(
        `SELECT nombre_archivo, url_externa, tipo, created_at
         FROM adjuntos
         WHERE comanda_id = ? AND tipo IN ('diseno', 'referencia')
         ORDER BY created_at ASC, id ASC`,
      )
      .all(row.id)
      .map((adj) => ({
        nombreArchivo: adj.nombre_archivo,
        urlExterna: adj.url_externa,
        tipo: adj.tipo,
        createdAt: adj.created_at,
      }));

    const etapasCompletadas = etapas.filter((e) => e.estado === 'completada').length;
    const progresoPct = computeComandaProgressPct(
      totalChecks,
      totalChecksDone,
      etapas.length,
      etapasCompletadas,
    );

    return {
      codigoComanda: row.codigo_comanda,
      estadoGeneral: row.estado_general,
      progresoPct,
      proyectoNombre: row.proyecto_nombre,
      clienteNombre: maskClientName(row.cliente_nombre),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      especificacion3dJson: row.especificacion_3d_json,
      items,
      etapas,
      adjuntos,
    };
  }

  private nextCodigoComanda(): string {
    const existsStmt = this.db.prepare<{ id: number }, [string]>(
      'SELECT id FROM comandas WHERE UPPER(TRIM(codigo_comanda)) = ? LIMIT 1',
    );
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const candidate = generateComandaCodeCandidate();
      if (!existsStmt.get(candidate)) {
        return candidate;
      }
    }
    throw new Error('No se pudo generar un código único de comanda.');
  }

  private resolveRoleId(rolId?: number, rolCodigo?: RoleCode): number {
    if (rolId !== undefined) {
      const row = this.db
        .prepare<{ id: number }, [number]>('SELECT id FROM roles WHERE id = ?')
        .get(rolId);
      if (!row) throw badRequest('El rol de etapa especificado no existe.');
      return row.id;
    }
    if (rolCodigo !== undefined) {
      const row = this.db
        .prepare<{ id: number }, [string]>('SELECT id FROM roles WHERE codigo = ?')
        .get(rolCodigo);
      if (!row) throw badRequest(`El rol "${rolCodigo}" no existe.`);
      return row.id;
    }
    throw badRequest('Cada etapa debe especificar rolId o rolCodigo.');
  }

  createComanda(input: CreateComandaRepoInput, actor: AuthUser): ComandaDetail {
    const proyecto = this.db
      .prepare<{ id: number; cliente_id: number }, [number]>(
        'SELECT id, cliente_id FROM proyectos WHERE id = ?',
      )
      .get(input.proyectoId);

    if (!proyecto) {
      throw badRequest('El proyecto especificado no existe.');
    }

    const clienteId = input.clienteId ?? proyecto.cliente_id;
    const clienteExists = this.db
      .prepare<{ id: number }, [number]>('SELECT id FROM clientes WHERE id = ?')
      .get(clienteId);
    if (!clienteExists) {
      throw badRequest('El cliente especificado no existe.');
    }

    const validatedAdjuntos = (input.adjuntos ?? []).map((adj) => ({
      ...adj,
      urlExterna: validateHttpUrl(adj.urlExterna),
    }));

    const tx = this.db.transaction(() => {
      const now = new Date().toISOString();
      const codigoComanda = this.nextCodigoComanda();

      const matSnapshots: Array<{
        materialId: number;
        cantidad: number;
        costoUnitarioSnapshot: number;
      }> = [];

      for (const mInput of input.materiales ?? []) {
        if (!Number.isFinite(mInput.cantidad) || mInput.cantidad <= 0) {
          throw badRequest('La cantidad de cada material debe ser mayor que 0.');
        }
        const mat = this.db
          .prepare<{ id: number; costo_unitario_actual: number }, [number]>(
            'SELECT id, costo_unitario_actual FROM materiales WHERE id = ?',
          )
          .get(mInput.materialId);
        if (!mat) {
          throw badRequest(`El material #${mInput.materialId} no existe.`);
        }
        matSnapshots.push({
          materialId: mat.id,
          cantidad: mInput.cantidad,
          costoUnitarioSnapshot: mat.costo_unitario_actual,
        });
      }

      const costoMateriales = roundUsd(
        matSnapshots.reduce(
          (acc, m) => acc + roundUsd(m.cantidad * m.costoUnitarioSnapshot),
          0,
        ),
      );

      let margenPct = 0;
      let precioVentaUsd = 0;

      if (actor.puedeVerCostos) {
        margenPct =
          input.margenPct !== undefined ? roundUsd(Math.max(0, input.margenPct)) : 0;
        precioVentaUsd =
          input.precioVentaUsd !== undefined
            ? roundUsd(Math.max(0, input.precioVentaUsd))
            : roundUsd(costoMateriales * (1 + margenPct / 100));
      } else {
        margenPct = matSnapshots.length > 0 ? 45 : 0;
        precioVentaUsd =
          input.precioVentaUsd !== undefined
            ? roundUsd(Math.max(0, input.precioVentaUsd))
            : roundUsd(costoMateriales * (1 + margenPct / 100));
      }

      const res = this.db
        .prepare(
          `INSERT INTO comandas (
            codigo_comanda, proyecto_id, cliente_id, estado_general, notas_internas,
            especificacion_3d_json, margen_pct, precio_venta_usd, created_at, updated_at
          ) VALUES (?, ?, ?, 'pendiente', ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          codigoComanda,
          input.proyectoId,
          clienteId,
          input.notasInternas ?? null,
          input.especificacion3dJson ?? null,
          margenPct,
          precioVentaUsd,
          now,
          now,
        );
      const comandaId = Number(res.lastInsertRowid);

      const insertItem = this.db.prepare(
        `INSERT INTO comanda_items (comanda_id, producto, medida, cantidad, especificaciones)
         VALUES (?, ?, ?, ?, ?)`,
      );
      for (const item of input.items ?? []) {
        const qty = item.cantidad ?? 1;
        if (!Number.isInteger(qty) || qty <= 0) {
          throw badRequest('La cantidad de cada producto debe ser un entero mayor que 0.');
        }
        insertItem.run(
          comandaId,
          item.producto.trim(),
          item.medida ?? null,
          qty,
          item.especificaciones ?? null,
        );
      }

      const insertEtapa = this.db.prepare(
        `INSERT INTO comanda_etapas
          (comanda_id, rol_id, nombre_etapa, orden, estado, iniciada_at, completada_at)
         VALUES (?, ?, ?, ?, 'pendiente', NULL, NULL)`,
      );
      const insertCheck = this.db.prepare(
        `INSERT INTO comanda_checklist
          (etapa_id, descripcion, completado, completado_por, completado_at)
         VALUES (?, ?, 0, NULL, NULL)`,
      );

      (input.etapas ?? []).forEach((etapa, idx) => {
        const rolId = this.resolveRoleId(etapa.rolId, etapa.rolCodigo);
        const orden = etapa.orden ?? idx + 1;
        const etapaRes = insertEtapa.run(
          comandaId,
          rolId,
          etapa.nombreEtapa.trim(),
          orden,
        );
        const etapaId = Number(etapaRes.lastInsertRowid);

        for (const desc of etapa.checklist ?? []) {
          const clean = desc.trim();
          if (clean.length > 0) {
            insertCheck.run(etapaId, clean);
          }
        }
      });

      const insertMat = this.db.prepare(
        `INSERT INTO comanda_materiales (comanda_id, material_id, cantidad, costo_unitario_snapshot)
         VALUES (?, ?, ?, ?)`,
      );
      for (const m of matSnapshots) {
        insertMat.run(comandaId, m.materialId, m.cantidad, m.costoUnitarioSnapshot);
      }

      const insertAdj = this.db.prepare(
        `INSERT INTO adjuntos (comanda_id, nombre_archivo, url_externa, tipo, subido_por, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      );
      for (const adj of validatedAdjuntos) {
        insertAdj.run(
          comandaId,
          adj.nombreArchivo.trim(),
          adj.urlExterna,
          adj.tipo,
          actor.id,
          now,
        );
      }

      return comandaId;
    });

    const newId = tx();
    return this.getComandaDetail(newId, actor);
  }

  toggleChecklistItem(
    comandaId: number,
    checkId: number,
    completado: boolean,
    actor: AuthUser,
  ): ComandaDetail {
    const tx = this.db.transaction(() => {
      const checkRow = this.db
        .prepare<
          {
            id: number;
            etapa_id: number;
            comanda_id: number;
            rol_id: number;
            etapa_estado: EtapaEstado;
            iniciada_at: string | null;
            estado_general: ComandaEstadoGeneral;
          },
          [number]
        >(
          `SELECT
             ck.id,
             ck.etapa_id,
             e.comanda_id,
             e.rol_id,
             e.estado AS etapa_estado,
             e.iniciada_at,
             c.estado_general
           FROM comanda_checklist ck
           INNER JOIN comanda_etapas e ON e.id = ck.etapa_id
           INNER JOIN comandas c ON c.id = e.comanda_id
           WHERE ck.id = ?`,
        )
        .get(checkId);

      if (!checkRow || checkRow.comanda_id !== comandaId) {
        throw notFound('Ítem de checklist no encontrado en esta comanda.');
      }

      if (!actor.esAdmin && actor.rolId !== checkRow.rol_id) {
        throw forbidden('No tienes permisos para marcar el checklist de una etapa de otro rol.');
      }

      const now = new Date().toISOString();

      this.db
        .prepare(
          `UPDATE comanda_checklist
           SET completado = ?, completado_por = ?, completado_at = ?
           WHERE id = ?`,
        )
        .run(completado ? 1 : 0, completado ? actor.id : null, completado ? now : null, checkId);

      const stageStats = this.db
        .prepare<{ total: number; done: number }, [number]>(
          `SELECT
             COUNT(*) AS total,
             COALESCE(SUM(CASE WHEN completado = 1 THEN 1 ELSE 0 END), 0) AS done
           FROM comanda_checklist
           WHERE etapa_id = ?`,
        )
        .get(checkRow.etapa_id)!;

      let nextEtapaEstado: EtapaEstado = 'pendiente';
      let nextIniciadaAt: string | null = checkRow.iniciada_at;
      let nextCompletadaAt: string | null = null;

      if (stageStats.total > 0 && stageStats.done === stageStats.total) {
        nextEtapaEstado = 'completada';
        nextIniciadaAt = nextIniciadaAt ?? now;
        nextCompletadaAt = now;
      } else if (stageStats.done > 0) {
        nextEtapaEstado = 'en_proceso';
        nextIniciadaAt = nextIniciadaAt ?? now;
        nextCompletadaAt = null;
      } else {
        nextEtapaEstado = 'pendiente';
        nextCompletadaAt = null;
      }

      this.db
        .prepare(
          `UPDATE comanda_etapas
           SET estado = ?, iniciada_at = ?, completada_at = ?
           WHERE id = ?`,
        )
        .run(nextEtapaEstado, nextIniciadaAt, nextCompletadaAt, checkRow.etapa_id);

      const allStages = this.db
        .prepare<{ estado: EtapaEstado }, [number]>(
          'SELECT estado FROM comanda_etapas WHERE comanda_id = ?',
        )
        .all(comandaId);

      let nextEstadoGeneral: ComandaEstadoGeneral = checkRow.estado_general;
      if (checkRow.estado_general !== 'entregada') {
        if (allStages.length > 0 && allStages.every((s) => s.estado === 'completada')) {
          nextEstadoGeneral = 'completada';
        } else if (
          allStages.some((s) => s.estado === 'en_proceso' || s.estado === 'completada')
        ) {
          nextEstadoGeneral = 'en_proceso';
        } else {
          nextEstadoGeneral = 'pendiente';
        }
      }

      this.db
        .prepare(
          `UPDATE comandas
           SET estado_general = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(nextEstadoGeneral, now, comandaId);
    });

    tx();
    return this.getComandaDetail(comandaId, actor);
  }

  updateComandaEstado(
    comandaId: number,
    estadoGeneral: ComandaEstadoGeneral,
    actor: AuthUser,
  ): ComandaDetail {
    const exists = this.db
      .prepare<{ id: number }, [number]>('SELECT id FROM comandas WHERE id = ?')
      .get(comandaId);

    if (!exists) {
      throw notFound('Comanda no encontrada.');
    }

    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE comandas SET estado_general = ?, updated_at = ? WHERE id = ?')
      .run(estadoGeneral, now, comandaId);

    return this.getComandaDetail(comandaId, actor);
  }

  addAdjunto(
    comandaId: number,
    input: CreateAdjuntoRepoInput,
    actor: AuthUser,
  ): AdjuntoRecord {
    const exists = this.db
      .prepare<{ id: number }, [number]>('SELECT id FROM comandas WHERE id = ?')
      .get(comandaId);

    if (!exists) {
      throw notFound('Comanda no encontrada.');
    }

    this.assertEmployeeHasAccess(comandaId, actor);

    const urlExterna = validateHttpUrl(input.urlExterna);
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO adjuntos (comanda_id, nombre_archivo, url_externa, tipo, subido_por, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(comandaId, input.nombreArchivo.trim(), urlExterna, input.tipo, actor.id, now);

    const newId = Number(res.lastInsertRowid);
    const row = this.db
      .prepare<AdjuntoRow, [number]>(
        `SELECT a.id, a.comanda_id, a.nombre_archivo, a.url_externa, a.tipo,
                a.subido_por, emp.nombre AS subido_por_nombre, a.created_at
         FROM adjuntos a
         LEFT JOIN empleados emp ON emp.id = a.subido_por
         WHERE a.id = ?`,
      )
      .get(newId)!;

    return {
      id: row.id,
      comandaId: row.comanda_id,
      nombreArchivo: row.nombre_archivo,
      urlExterna: row.url_externa,
      tipo: row.tipo,
      subidoPor: row.subido_por,
      subidoPorNombre: row.subido_por_nombre,
      createdAt: row.created_at,
    };
  }
}
