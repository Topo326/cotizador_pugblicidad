import { randomBytes } from 'node:crypto';
import type { SqlDatabase, SqlExecutor } from '../db/database.js';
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

export function buildItemsResumen(
  items: ReadonlyArray<{ producto: string; medida: string | null; cantidad: number }>,
): string {
  return items
    .map((item) => {
      const medida = item.medida ? ` (${item.medida})` : '';
      return `${Number(item.cantidad)}x ${item.producto}${medida}`;
    })
    .join(', ');
}

function mapComandaSummary(
  row: ComandaRow,
  itemsResumen: string,
  canSeeCosts: boolean,
): ComandaSummary {
  const etapasTotal = Number(row.etapas_total);
  const etapasCompletadas = Number(row.etapas_completadas);
  const checksTotal = Number(row.checks_total);
  const checksCompletados = Number(row.checks_completados);
  const progresoPct = computeComandaProgressPct(
    checksTotal,
    checksCompletados,
    etapasTotal,
    etapasCompletadas,
  );

  const summary: ComandaSummary = {
    id: Number(row.id),
    codigoComanda: row.codigo_comanda,
    proyectoId: Number(row.proyecto_id),
    proyectoNombre: row.proyecto_nombre,
    clienteId: Number(row.cliente_id),
    clienteNombre: row.cliente_nombre,
    estadoGeneral: row.estado_general,
    // notas_internas: visible para taller/admin, NUNCA al cliente público
    notasInternas: row.notas_internas,
    itemsResumen,
    progresoPct,
    etapasTotal,
    etapasCompletadas,
    checksTotal,
    checksCompletados,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (canSeeCosts) {
    summary.costoMaterialesUsd = roundUsd(Number(row.costo_materiales_usd));
    summary.margenPct = Number(row.margen_pct);
    summary.precioVentaUsd = Number(row.precio_venta_usd);
  }

  return summary;
}

export class ComandaRepository {
  constructor(private readonly db: SqlDatabase) {}

  private async loadItemsResumenMap(comandaIds: number[]): Promise<Map<number, string>> {
    const map = new Map<number, string>();
    if (comandaIds.length === 0) return map;

    const placeholders = comandaIds.map(() => '?').join(', ');
    const rows = await this.db.all<ProductItemRow>(
      `SELECT id, comanda_id, producto, medida, cantidad, especificaciones
       FROM comanda_items
       WHERE comanda_id IN (${placeholders})
       ORDER BY id ASC`,
      comandaIds,
    );

    const grouped = new Map<number, ProductItemRow[]>();
    for (const row of rows) {
      const comandaId = Number(row.comanda_id);
      const list = grouped.get(comandaId) ?? [];
      list.push(row);
      grouped.set(comandaId, list);
    }

    for (const [id, list] of grouped.entries()) {
      map.set(id, buildItemsResumen(list));
    }
    return map;
  }

  private async assertEmployeeHasAccess(comandaId: number, user: AuthUser): Promise<void> {
    if (user.esAdmin || user.puedeCrearComandas) return;
    const assigned = await this.db.get<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt
       FROM comanda_etapas
       WHERE comanda_id = ? AND rol_id = ?`,
      [comandaId, user.rolId],
    );
    if (!assigned || Number(assigned.cnt) === 0) {
      throw forbidden('No tienes etapas asignadas en esta comanda.');
    }
  }

  async listComandas(user: AuthUser): Promise<ComandaSummary[]> {
    const canSeeAll = user.esAdmin || user.puedeCrearComandas;
    const rows = canSeeAll
      ? await this.db.all<ComandaRow>(
          `${COMANDA_SUMMARY_SELECT}
           ORDER BY c.updated_at DESC, c.id DESC`,
        )
      : await this.db.all<ComandaRow>(
          `${COMANDA_SUMMARY_SELECT}
           WHERE EXISTS (
             SELECT 1 FROM comanda_etapas e
             WHERE e.comanda_id = c.id
               AND e.rol_id = ?
               AND e.estado <> 'completada'
           )
           ORDER BY c.updated_at DESC, c.id DESC`,
          [user.rolId],
        );

    const resumenMap = await this.loadItemsResumenMap(rows.map((r) => Number(r.id)));
    return rows.map((row) =>
      mapComandaSummary(row, resumenMap.get(Number(row.id)) ?? '', user.puedeVerCostos),
    );
  }

  async getComandaDetail(id: number, user: AuthUser): Promise<ComandaDetail> {
    const row = await this.db.get<ComandaRow>(
      `${COMANDA_SUMMARY_SELECT}
       WHERE c.id = ?
       LIMIT 1`,
      [id],
    );

    if (!row) {
      throw notFound('Comanda no encontrada.');
    }

    await this.assertEmployeeHasAccess(id, user);

    const [itemRows, etapaRows, checkRows, materialRows, adjuntoRows] = await Promise.all([
      this.db.all<ProductItemRow>(
        `SELECT id, comanda_id, producto, medida, cantidad, especificaciones
         FROM comanda_items
         WHERE comanda_id = ?
         ORDER BY id ASC`,
        [id],
      ),
      this.db.all<EtapaRow>(
        `SELECT
           e.id, e.comanda_id, e.rol_id,
           r.codigo AS rol_codigo, r.nombre AS rol_nombre,
           e.nombre_etapa, e.orden, e.estado, e.iniciada_at, e.completada_at
         FROM comanda_etapas e
         INNER JOIN roles r ON r.id = e.rol_id
         WHERE e.comanda_id = ?
         ORDER BY e.orden ASC, e.id ASC`,
        [id],
      ),
      this.db.all<ChecklistRow>(
        `SELECT
           ck.id, ck.etapa_id, ck.descripcion, ck.completado,
           ck.completado_por, emp.nombre AS completado_por_nombre,
           ck.completado_at
         FROM comanda_checklist ck
         INNER JOIN comanda_etapas e ON e.id = ck.etapa_id
         LEFT JOIN empleados emp ON emp.id = ck.completado_por
         WHERE e.comanda_id = ?
         ORDER BY ck.id ASC`,
        [id],
      ),
      this.db.all<ComandaMaterialRow>(
        `SELECT
           cm.id, cm.comanda_id, cm.material_id,
           m.nombre AS material_nombre, m.unidad,
           cm.cantidad, cm.costo_unitario_snapshot
         FROM comanda_materiales cm
         INNER JOIN materiales m ON m.id = cm.material_id
         WHERE cm.comanda_id = ?
         ORDER BY cm.id ASC`,
        [id],
      ),
      this.db.all<AdjuntoRow>(
        `SELECT
           a.id, a.comanda_id, a.nombre_archivo, a.url_externa, a.tipo,
           a.subido_por, emp.nombre AS subido_por_nombre, a.created_at
         FROM adjuntos a
         LEFT JOIN empleados emp ON emp.id = a.subido_por
         WHERE a.comanda_id = ?
         ORDER BY a.created_at ASC, a.id ASC`,
        [id],
      ),
    ]);

    const items: ComandaProductItem[] = itemRows.map((item) => ({
      id: Number(item.id),
      comandaId: Number(item.comanda_id),
      producto: item.producto,
      medida: item.medida,
      cantidad: Number(item.cantidad),
      especificaciones: item.especificaciones,
    }));

    const checksByEtapa = new Map<number, ComandaChecklistItem[]>();
    for (const ck of checkRows) {
      const etapaId = Number(ck.etapa_id);
      const list = checksByEtapa.get(etapaId) ?? [];
      list.push({
        id: Number(ck.id),
        etapaId,
        descripcion: ck.descripcion,
        completado: Number(ck.completado) === 1,
        completadoPor: ck.completado_por !== null ? Number(ck.completado_por) : null,
        completadoPorNombre: ck.completado_por_nombre,
        completadoAt: ck.completado_at,
      });
      checksByEtapa.set(etapaId, list);
    }

    const etapas: ComandaEtapaRecord[] = etapaRows.map((e) => {
      const etapaId = Number(e.id);
      const checklist = checksByEtapa.get(etapaId) ?? [];
      return {
        id: etapaId,
        comandaId: Number(e.comanda_id),
        rolId: Number(e.rol_id),
        rolCodigo: e.rol_codigo,
        rolNombre: e.rol_nombre,
        nombreEtapa: e.nombre_etapa,
        orden: Number(e.orden),
        estado: e.estado,
        iniciadaAt: e.iniciada_at,
        completadaAt: e.completada_at,
        checksTotal: checklist.length,
        checksCompletados: checklist.filter((c) => c.completado).length,
        checklist,
      };
    });

    const materiales: ComandaMaterialRecord[] = materialRows.map((mat) => {
      const cantidad = Number(mat.cantidad);
      const costoSnapshot = Number(mat.costo_unitario_snapshot);
      const rec: ComandaMaterialRecord = {
        id: Number(mat.id),
        comandaId: Number(mat.comanda_id),
        materialId: Number(mat.material_id),
        materialNombre: mat.material_nombre,
        unidad: mat.unidad,
        cantidad,
      };
      if (user.puedeVerCostos) {
        rec.costoUnitarioSnapshot = costoSnapshot;
        rec.subtotalSnapshot = roundUsd(cantidad * costoSnapshot);
      }
      return rec;
    });

    const canSeeComprobantes = user.esAdmin || user.puedeCrearComandas;
    const adjuntos: AdjuntoRecord[] = adjuntoRows
      .filter((adj) => canSeeComprobantes || adj.tipo !== 'comprobante')
      .map((adj) => ({
        id: Number(adj.id),
        comandaId: Number(adj.comanda_id),
        nombreArchivo: adj.nombre_archivo,
        urlExterna: adj.url_externa,
        tipo: adj.tipo,
        subidoPor: adj.subido_por !== null ? Number(adj.subido_por) : null,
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

  async getPublicComandaByCodigo(codigo: string): Promise<PublicComandaView | null> {
    const normalized = codigo.trim().toUpperCase();
    if (!normalized) return null;

    const row = await this.db.get<PublicComandaRow>(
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
      [normalized],
    );

    if (!row) return null;
    const comandaId = Number(row.id);

    const [itemRows, etapaRows, checkRows, adjuntoRows] = await Promise.all([
      this.db.all<{
        id: number;
        producto: string;
        medida: string | null;
        cantidad: number;
        especificaciones: string | null;
      }>(
        `SELECT id, producto, medida, cantidad, especificaciones
         FROM comanda_items
         WHERE comanda_id = ?
         ORDER BY id ASC`,
        [comandaId],
      ),
      this.db.all<{
        id: number;
        orden: number;
        nombre_etapa: string;
        estado: EtapaEstado;
        iniciada_at: string | null;
        completada_at: string | null;
      }>(
        `SELECT id, orden, nombre_etapa, estado, iniciada_at, completada_at
         FROM comanda_etapas
         WHERE comanda_id = ?
         ORDER BY orden ASC, id ASC`,
        [comandaId],
      ),
      this.db.all<{
        etapa_id: number;
        descripcion: string;
        completado: number;
        completado_at: string | null;
      }>(
        `SELECT ck.etapa_id, ck.descripcion, ck.completado, ck.completado_at
         FROM comanda_checklist ck
         INNER JOIN comanda_etapas e ON e.id = ck.etapa_id
         WHERE e.comanda_id = ?
         ORDER BY ck.id ASC`,
        [comandaId],
      ),
      this.db.all<{
        nombre_archivo: string;
        url_externa: string;
        tipo: 'diseno' | 'referencia';
        created_at: string;
      }>(
        `SELECT nombre_archivo, url_externa, tipo, created_at
         FROM adjuntos
         WHERE comanda_id = ? AND tipo IN ('diseno', 'referencia')
         ORDER BY created_at ASC, id ASC`,
        [comandaId],
      ),
    ]);

    const items: PublicComandaProductItem[] = itemRows.map((item) => ({
      id: Number(item.id),
      producto: item.producto,
      medida: item.medida,
      cantidad: Number(item.cantidad),
      especificaciones: item.especificaciones,
    }));

    const checksByEtapa = new Map<
      number,
      Array<{ descripcion: string; completado: boolean; completadoAt: string | null }>
    >();
    let totalChecks = 0;
    let totalChecksDone = 0;

    for (const ck of checkRows) {
      totalChecks += 1;
      const done = Number(ck.completado) === 1;
      if (done) totalChecksDone += 1;
      const etapaId = Number(ck.etapa_id);
      const list = checksByEtapa.get(etapaId) ?? [];
      list.push({
        descripcion: ck.descripcion,
        completado: done,
        completadoAt: ck.completado_at,
      });
      checksByEtapa.set(etapaId, list);
    }

    const etapas: PublicComandaEtapa[] = etapaRows.map((e) => {
      const etapaId = Number(e.id);
      const checklist = checksByEtapa.get(etapaId) ?? [];
      return {
        id: etapaId,
        orden: Number(e.orden),
        nombreEtapa: e.nombre_etapa,
        estado: e.estado,
        iniciadaAt: e.iniciada_at,
        completadaAt: e.completada_at,
        checksTotal: checklist.length,
        checksCompletados: checklist.filter((c) => c.completado).length,
        checklist,
      };
    });

    const adjuntos: PublicComandaAdjunto[] = adjuntoRows.map((adj) => ({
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

  private async nextCodigoComanda(exec: SqlExecutor): Promise<string> {
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const candidate = generateComandaCodeCandidate();
      const exists = await exec.get<{ id: number }>(
        'SELECT id FROM comandas WHERE UPPER(TRIM(codigo_comanda)) = ? LIMIT 1',
        [candidate],
      );
      if (!exists) {
        return candidate;
      }
    }
    throw new Error('No se pudo generar un código único de comanda.');
  }

  private async resolveRoleId(
    exec: SqlExecutor,
    rolId?: number,
    rolCodigo?: RoleCode,
  ): Promise<number> {
    if (rolId !== undefined) {
      const row = await exec.get<{ id: number }>('SELECT id FROM roles WHERE id = ?', [rolId]);
      if (!row) throw badRequest('El rol de etapa especificado no existe.');
      return Number(row.id);
    }
    if (rolCodigo !== undefined) {
      const row = await exec.get<{ id: number }>('SELECT id FROM roles WHERE codigo = ?', [
        rolCodigo,
      ]);
      if (!row) throw badRequest(`El rol "${rolCodigo}" no existe.`);
      return Number(row.id);
    }
    throw badRequest('Cada etapa debe especificar rolId o rolCodigo.');
  }

  async createComanda(input: CreateComandaRepoInput, actor: AuthUser): Promise<ComandaDetail> {
    const proyecto = await this.db.get<{ id: number; cliente_id: number }>(
      'SELECT id, cliente_id FROM proyectos WHERE id = ?',
      [input.proyectoId],
    );

    if (!proyecto) {
      throw badRequest('El proyecto especificado no existe.');
    }

    const clienteId = input.clienteId ?? Number(proyecto.cliente_id);
    const clienteExists = await this.db.get<{ id: number }>(
      'SELECT id FROM clientes WHERE id = ?',
      [clienteId],
    );
    if (!clienteExists) {
      throw badRequest('El cliente especificado no existe.');
    }

    const validatedAdjuntos = (input.adjuntos ?? []).map((adj) => ({
      ...adj,
      urlExterna: validateHttpUrl(adj.urlExterna),
    }));

    const newId = await this.db.transaction(async (tx) => {
      const now = new Date().toISOString();
      const codigoComanda = await this.nextCodigoComanda(tx);

      const matSnapshots: Array<{
        materialId: number;
        cantidad: number;
        costoUnitarioSnapshot: number;
      }> = [];

      for (const mInput of input.materiales ?? []) {
        if (!Number.isFinite(mInput.cantidad) || mInput.cantidad <= 0) {
          throw badRequest('La cantidad de cada material debe ser mayor que 0.');
        }
        const mat = await tx.get<{ id: number; costo_unitario_actual: number }>(
          'SELECT id, costo_unitario_actual FROM materiales WHERE id = ?',
          [mInput.materialId],
        );
        if (!mat) {
          throw badRequest(`El material #${mInput.materialId} no existe.`);
        }
        matSnapshots.push({
          materialId: Number(mat.id),
          cantidad: mInput.cantidad,
          costoUnitarioSnapshot: Number(mat.costo_unitario_actual),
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

      const res = await tx.run(
        `INSERT INTO comandas (
          codigo_comanda, proyecto_id, cliente_id, estado_general, notas_internas,
          especificacion_3d_json, margen_pct, precio_venta_usd, created_at, updated_at
        ) VALUES (?, ?, ?, 'pendiente', ?, ?, ?, ?, ?, ?)`,
        [
          codigoComanda,
          input.proyectoId,
          clienteId,
          input.notasInternas ?? null,
          input.especificacion3dJson ?? null,
          margenPct,
          precioVentaUsd,
          now,
          now,
        ],
      );
      const comandaId = Number(res.lastInsertRowid);

      for (const item of input.items ?? []) {
        const qty = item.cantidad ?? 1;
        if (!Number.isInteger(qty) || qty <= 0) {
          throw badRequest('La cantidad de cada producto debe ser un entero mayor que 0.');
        }
        await tx.run(
          `INSERT INTO comanda_items (comanda_id, producto, medida, cantidad, especificaciones)
           VALUES (?, ?, ?, ?, ?)`,
          [comandaId, item.producto.trim(), item.medida ?? null, qty, item.especificaciones ?? null],
        );
      }

      const etapasInput = input.etapas ?? [];
      for (let idx = 0; idx < etapasInput.length; idx += 1) {
        const etapa = etapasInput[idx]!;
        const rolId = await this.resolveRoleId(tx, etapa.rolId, etapa.rolCodigo);
        const orden = etapa.orden ?? idx + 1;
        const etapaRes = await tx.run(
          `INSERT INTO comanda_etapas
            (comanda_id, rol_id, nombre_etapa, orden, estado, iniciada_at, completada_at)
           VALUES (?, ?, ?, ?, 'pendiente', NULL, NULL)`,
          [comandaId, rolId, etapa.nombreEtapa.trim(), orden],
        );
        const etapaId = Number(etapaRes.lastInsertRowid);

        for (const desc of etapa.checklist ?? []) {
          const clean = desc.trim();
          if (clean.length > 0) {
            await tx.run(
              `INSERT INTO comanda_checklist
                (etapa_id, descripcion, completado, completado_por, completado_at)
               VALUES (?, ?, 0, NULL, NULL)`,
              [etapaId, clean],
            );
          }
        }
      }

      for (const m of matSnapshots) {
        await tx.run(
          `INSERT INTO comanda_materiales (comanda_id, material_id, cantidad, costo_unitario_snapshot)
           VALUES (?, ?, ?, ?)`,
          [comandaId, m.materialId, m.cantidad, m.costoUnitarioSnapshot],
        );
      }

      for (const adj of validatedAdjuntos) {
        await tx.run(
          `INSERT INTO adjuntos (comanda_id, nombre_archivo, url_externa, tipo, subido_por, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [comandaId, adj.nombreArchivo.trim(), adj.urlExterna, adj.tipo, actor.id, now],
        );
      }

      return comandaId;
    });

    return this.getComandaDetail(newId, actor);
  }

  async toggleChecklistItem(
    comandaId: number,
    checkId: number,
    completado: boolean,
    actor: AuthUser,
  ): Promise<ComandaDetail> {
    await this.db.transaction(async (tx) => {
      const checkRow = await tx.get<{
        id: number;
        etapa_id: number;
        comanda_id: number;
        rol_id: number;
        etapa_estado: EtapaEstado;
        iniciada_at: string | null;
        estado_general: ComandaEstadoGeneral;
      }>(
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
        [checkId],
      );

      if (!checkRow || Number(checkRow.comanda_id) !== comandaId) {
        throw notFound('Ítem de checklist no encontrado en esta comanda.');
      }

      if (!actor.esAdmin && actor.rolId !== Number(checkRow.rol_id)) {
        throw forbidden('No tienes permisos para marcar el checklist de una etapa de otro rol.');
      }

      const now = new Date().toISOString();
      const etapaId = Number(checkRow.etapa_id);

      await tx.run(
        `UPDATE comanda_checklist
         SET completado = ?, completado_por = ?, completado_at = ?
         WHERE id = ?`,
        [completado ? 1 : 0, completado ? actor.id : null, completado ? now : null, checkId],
      );

      const stageStats = await tx.get<{ total: number; done: number }>(
        `SELECT
           COUNT(*) AS total,
           COALESCE(SUM(CASE WHEN completado = 1 THEN 1 ELSE 0 END), 0) AS done
         FROM comanda_checklist
         WHERE etapa_id = ?`,
        [etapaId],
      );

      const total = Number(stageStats?.total ?? 0);
      const done = Number(stageStats?.done ?? 0);

      let nextEtapaEstado: EtapaEstado = 'pendiente';
      let nextIniciadaAt: string | null = checkRow.iniciada_at;
      let nextCompletadaAt: string | null = null;

      if (total > 0 && done === total) {
        nextEtapaEstado = 'completada';
        nextIniciadaAt = nextIniciadaAt ?? now;
        nextCompletadaAt = now;
      } else if (done > 0) {
        nextEtapaEstado = 'en_proceso';
        nextIniciadaAt = nextIniciadaAt ?? now;
        nextCompletadaAt = null;
      } else {
        nextEtapaEstado = 'pendiente';
        nextCompletadaAt = null;
      }

      await tx.run(
        `UPDATE comanda_etapas
         SET estado = ?, iniciada_at = ?, completada_at = ?
         WHERE id = ?`,
        [nextEtapaEstado, nextIniciadaAt, nextCompletadaAt, etapaId],
      );

      const allStages = await tx.all<{ estado: EtapaEstado }>(
        'SELECT estado FROM comanda_etapas WHERE comanda_id = ?',
        [comandaId],
      );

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

      await tx.run(
        `UPDATE comandas
         SET estado_general = ?, updated_at = ?
         WHERE id = ?`,
        [nextEstadoGeneral, now, comandaId],
      );
    });

    return this.getComandaDetail(comandaId, actor);
  }

  async reopenEtapa(
    comandaId: number,
    etapaId: number,
    actor: AuthUser,
    motivo?: string | null,
  ): Promise<ComandaDetail> {
    await this.db.transaction(async (tx) => {
      const row = await tx.get<{
        id: number;
        comanda_id: number;
        nombre_etapa: string;
        iniciada_at: string | null;
        estado_general: ComandaEstadoGeneral;
        notas_internas: string | null;
      }>(
        `SELECT
           e.id,
           e.comanda_id,
           e.nombre_etapa,
           e.iniciada_at,
           c.estado_general,
           c.notas_internas
         FROM comanda_etapas e
         INNER JOIN comandas c ON c.id = e.comanda_id
         WHERE e.id = ?`,
        [etapaId],
      );

      if (!row || Number(row.comanda_id) !== comandaId) {
        throw notFound('Etapa no encontrada en esta comanda.');
      }

      const now = new Date().toISOString();

      await tx.run(
        `UPDATE comanda_checklist
         SET completado = 0, completado_por = NULL, completado_at = NULL
         WHERE etapa_id = ?`,
        [etapaId],
      );

      await tx.run(
        `UPDATE comanda_etapas
         SET estado = 'en_proceso', iniciada_at = ?, completada_at = NULL
         WHERE id = ?`,
        [row.iniciada_at ?? now, etapaId],
      );

      const cleanMotivo = motivo?.trim() ?? '';
      const nextNotas = cleanMotivo
        ? row.notas_internas && row.notas_internas.trim().length > 0
          ? `${row.notas_internas.trim()}\n[Devolución Admin — ${row.nombre_etapa}]: ${cleanMotivo}`
          : `[Devolución Admin — ${row.nombre_etapa}]: ${cleanMotivo}`
        : row.notas_internas;

      const nextEstadoGeneral: ComandaEstadoGeneral =
        row.estado_general === 'entregada' ? 'entregada' : 'en_proceso';

      await tx.run(
        `UPDATE comandas
         SET estado_general = ?, notas_internas = ?, updated_at = ?
         WHERE id = ?`,
        [nextEstadoGeneral, nextNotas, now, comandaId],
      );
    });

    return this.getComandaDetail(comandaId, actor);
  }

  async setEspecificacion3d(
    comandaId: number,
    especificacion3dJson: string | null,
    actor: AuthUser,
  ): Promise<ComandaDetail> {
    const exists = await this.db.get<{ id: number }>('SELECT id FROM comandas WHERE id = ?', [
      comandaId,
    ]);
    if (!exists) {
      throw notFound('Comanda no encontrada.');
    }
    await this.db.run(
      'UPDATE comandas SET especificacion_3d_json = ?, updated_at = ? WHERE id = ?',
      [especificacion3dJson, new Date().toISOString(), comandaId],
    );
    return this.getComandaDetail(comandaId, actor);
  }

  async updateComandaEstado(
    comandaId: number,
    estadoGeneral: ComandaEstadoGeneral,
    actor: AuthUser,
  ): Promise<ComandaDetail> {
    const exists = await this.db.get<{ id: number }>('SELECT id FROM comandas WHERE id = ?', [
      comandaId,
    ]);

    if (!exists) {
      throw notFound('Comanda no encontrada.');
    }

    const now = new Date().toISOString();
    await this.db.run('UPDATE comandas SET estado_general = ?, updated_at = ? WHERE id = ?', [
      estadoGeneral,
      now,
      comandaId,
    ]);

    return this.getComandaDetail(comandaId, actor);
  }

  async addAdjunto(
    comandaId: number,
    input: CreateAdjuntoRepoInput,
    actor: AuthUser,
  ): Promise<AdjuntoRecord> {
    const exists = await this.db.get<{ id: number }>('SELECT id FROM comandas WHERE id = ?', [
      comandaId,
    ]);

    if (!exists) {
      throw notFound('Comanda no encontrada.');
    }

    await this.assertEmployeeHasAccess(comandaId, actor);

    const urlExterna = validateHttpUrl(input.urlExterna);
    const now = new Date().toISOString();
    const res = await this.db.run(
      `INSERT INTO adjuntos (comanda_id, nombre_archivo, url_externa, tipo, subido_por, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [comandaId, input.nombreArchivo.trim(), urlExterna, input.tipo, actor.id, now],
    );

    const newId = Number(res.lastInsertRowid);
    const row = await this.db.get<AdjuntoRow>(
      `SELECT a.id, a.comanda_id, a.nombre_archivo, a.url_externa, a.tipo,
              a.subido_por, emp.nombre AS subido_por_nombre, a.created_at
       FROM adjuntos a
       LEFT JOIN empleados emp ON emp.id = a.subido_por
       WHERE a.id = ?`,
      [newId],
    );
    if (!row) throw new Error('No se pudo recuperar el adjunto recién creado.');

    return {
      id: Number(row.id),
      comandaId: Number(row.comanda_id),
      nombreArchivo: row.nombre_archivo,
      urlExterna: row.url_externa,
      tipo: row.tipo,
      subidoPor: row.subido_por !== null ? Number(row.subido_por) : null,
      subidoPorNombre: row.subido_por_nombre,
      createdAt: row.created_at,
    };
  }
}
