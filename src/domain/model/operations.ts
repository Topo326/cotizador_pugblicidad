/**
 * Tipos puros de dominio para el módulo operativo de Agencia Pugblicidad:
 * autenticación/RBAC, clientes, proyectos, materiales, comandas, checklist,
 * adjuntos, auditoría, seguimiento público y métricas de avance.
 *
 * NO importa capas externas ni frameworks.
 */

export type RoleCode =
  | 'administrador'
  | 'ayudante_auxiliar'
  | 'fabricador'
  | 'dtf'
  | 'disenador'
  | 'instalador'
  | 'armador'
  | 'plotter'
  | 'atencion_cliente';

export interface RoleInfo {
  id: string;
  codigo: RoleCode;
  nombre: string;
  descripcion: string | null;
  esAdmin: boolean;
  puedeCrearComandas: boolean;
  puedeVerCostos: boolean;
  ordenFlujo: number;
  creadoEn: string;
}

export interface WorkerSummary {
  id: string;
  nombre: string;
  usuario: string;
  email: string;
  rolId: string;
  rolCodigo: RoleCode;
  rolNombre: string;
  activo: boolean;
  creadoEn: string;
  actualizadoEn: string;
}

export interface AuthUser {
  id: string;
  nombre: string;
  usuario: string;
  email: string;
  rolId: string;
  rolCodigo: RoleCode;
  rolNombre: string;
  esAdmin: boolean;
  puedeCrearComandas: boolean;
  puedeVerCostos: boolean;
  activo: boolean;
}

export interface LoginResult {
  token: string;
  expiresAt: string;
  user: AuthUser;
}

export type ComandaStatus =
  | 'pendiente'
  | 'en_progreso'
  | 'lista'
  | 'entregada'
  | 'cancelada';

export type ComandaPriority = 'baja' | 'normal' | 'alta' | 'urgente';

export type ComandaTipoTrabajo =
  | 'fachada'
  | 'corporeos'
  | 'cajaluz'
  | 'neon'
  | 'banner'
  | 'sticker'
  | 'pendon'
  | 'dtf'
  | 'plotter'
  | 'otro';

export type ProyectoEstado =
  | 'planificacion'
  | 'en_produccion'
  | 'instalacion'
  | 'completado'
  | 'cancelado';

export type ItemStatus = 'pendiente' | 'en_progreso' | 'completado';

export type AttachmentProvider = 'google_drive' | 'dropbox' | 'externo' | 'otro';

export type AttachmentType =
  | 'arte'
  | 'plano'
  | 'foto_sitio'
  | 'referencia'
  | 'entrega'
  | 'otro';

export interface ClienteRecord {
  id: string;
  nombre: string;
  empresa: string | null;
  telefono?: string | null;
  email?: string | null;
  notasInternas?: string | null;
  creadoEn: string;
}

export interface ProyectoRecord {
  id: string;
  clienteId: string;
  clienteNombre: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  estado: ProyectoEstado;
  fechaEntregaEstimada: string | null;
  creadoPor: string | null;
  creadoEn: string;
}

export interface MaterialRecord {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string;
  unidad: string;
  costoUnitarioUsd?: number;
  activo: boolean;
  actualizadoEn: string;
}

export interface ComandaItemRecord {
  id: string;
  comandaId: string;
  orden: number;
  titulo: string;
  descripcion: string | null;
  rolId: string;
  rolCodigo: RoleCode;
  rolNombre: string;
  trabajadorAsignadoId: string | null;
  trabajadorAsignadoNombre: string | null;
  estado: ItemStatus;
  visibleCliente: boolean;
  actualizadoPor: string | null;
  actualizadoPorNombre: string | null;
  completadoEn: string | null;
  actualizadoEn: string;
}

export interface ComandaMaterialRecord {
  id: string;
  comandaId: string;
  materialId: string;
  materialNombreSnapshot: string;
  unidadSnapshot: string;
  cantidad: number;
  costoUnitarioSnapshotUsd?: number;
  subtotalSnapshotUsd?: number;
  creadoEn: string;
}

export interface AdjuntoRecord {
  id: string;
  proyectoId: string | null;
  comandaId: string | null;
  nombre: string;
  url: string;
  proveedor: AttachmentProvider;
  tipo: AttachmentType;
  visibleCliente: boolean;
  subidoPor: string | null;
  subidoPorNombre: string | null;
  creadoEn: string;
}

export interface AuditoriaRecord {
  id: string;
  comandaId: string;
  itemId: string | null;
  actorTrabajadorId: string | null;
  actorNombre: string | null;
  actorRolCodigo: string;
  accion: string;
  estadoAnterior: string | null;
  estadoNuevo: string | null;
  detalle: string | null;
  creadoEn: string;
}

export interface ComandaSummary {
  id: string;
  codigo: string;
  proyectoId: string;
  proyectoCodigo: string;
  proyectoNombre: string;
  clienteId: string;
  clienteNombre: string;
  titulo: string;
  tipoTrabajo: ComandaTipoTrabajo;
  estado: ComandaStatus;
  prioridad: ComandaPriority;
  resumenPublico: string | null;
  notasInternas?: string | null;
  costoDirectoUsd?: number;
  margenPct?: number;
  precioVentaUsd?: number;
  progresoPct: number;
  itemsTotal: number;
  itemsCompletados: number;
  itemsEnProgreso: number;
  fechaEntregaEstimada: string | null;
  creadoPor: string | null;
  creadoEn: string;
  actualizadoEn: string;
}

export interface ComandaDetail extends ComandaSummary {
  especificacion3dJson: string | null;
  items: ComandaItemRecord[];
  materiales: ComandaMaterialRecord[];
  adjuntos: AdjuntoRecord[];
}

export interface PublicComandaItem {
  id: string;
  orden: number;
  titulo: string;
  descripcion: string | null;
  rolNombre: string;
  estado: ItemStatus;
  completadoEn: string | null;
}

export interface PublicComandaAdjunto {
  id: string;
  nombre: string;
  url: string;
  proveedor: AttachmentProvider;
  tipo: AttachmentType;
  creadoEn: string;
}

export interface PublicComandaView {
  codigo: string;
  titulo: string;
  proyectoNombre: string;
  clienteNombre: string;
  tipoTrabajo: ComandaTipoTrabajo;
  estado: ComandaStatus;
  prioridad: ComandaPriority;
  resumenPublico: string | null;
  especificacion3dJson: string | null;
  progresoPct: number;
  fechaEntregaEstimada: string | null;
  actualizadoEn: string;
  items: PublicComandaItem[];
  adjuntos: PublicComandaAdjunto[];
}

export interface CreateComandaItemInput {
  titulo: string;
  descripcion?: string | null;
  rolCodigo?: RoleCode;
  rolId?: string;
  trabajadorAsignadoId?: string | null;
  visibleCliente?: boolean;
}

export interface CreateComandaMaterialInput {
  materialId: string;
  cantidad: number;
}

export interface CreateAdjuntoInput {
  nombre: string;
  url: string;
  proveedor?: AttachmentProvider;
  tipo?: AttachmentType;
  visibleCliente?: boolean;
  proyectoId?: string | null;
}

export interface CreateComandaInput {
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
  items?: CreateComandaItemInput[];
  materiales?: CreateComandaMaterialInput[];
  adjuntos?: CreateAdjuntoInput[];
}

export interface CreateMaterialInput {
  codigo: string;
  nombre: string;
  categoria: string;
  unidad: string;
  costoUnitarioUsd: number;
  activo?: boolean;
}

export interface UpdateMaterialInput {
  nombre?: string;
  categoria?: string;
  unidad?: string;
  costoUnitarioUsd?: number;
  activo?: boolean;
}

export interface CreateClienteInput {
  nombre: string;
  empresa?: string | null;
  telefono?: string | null;
  email?: string | null;
  notasInternas?: string | null;
}

export interface CreateProyectoInput {
  clienteId: string;
  nombre: string;
  descripcion?: string | null;
  estado?: ProyectoEstado;
  fechaEntregaEstimada?: string | null;
}

export interface CreateTrabajadorInput {
  nombre: string;
  usuario: string;
  email: string;
  password: string;
  rolId?: string;
  rolCodigo?: RoleCode;
  activo?: boolean;
}

export interface UpdateTrabajadorInput {
  nombre?: string;
  email?: string;
  password?: string;
  rolId?: string;
  rolCodigo?: RoleCode;
  activo?: boolean;
}

export interface ProgressMetricsSummary {
  totalComandas: number;
  comandasEnProgreso: number;
  comandasListas: number;
  progresoPromedioPct: number;
  totalItems: number;
  itemsCompletados: number;
}

export interface ProgressByComanda {
  id: string;
  codigo: string;
  titulo: string;
  proyectoNombre: string;
  clienteNombre: string;
  estado: ComandaStatus;
  prioridad: ComandaPriority;
  progresoPct: number;
  itemsTotal: number;
  itemsCompletados: number;
  itemsEnProgreso: number;
  precioVentaUsd: number;
}

export interface ProgressByWorker {
  trabajadorId: string;
  nombre: string;
  usuario: string;
  rolCodigo: RoleCode;
  rolNombre: string;
  totalAsignados: number;
  completados: number;
  enProgreso: number;
  pendientes: number;
  progresoPct: number;
}

export interface ProgressByRole {
  rolCodigo: RoleCode;
  rolNombre: string;
  totalItems: number;
  completados: number;
  enProgreso: number;
  pendientes: number;
  progresoPct: number;
}

export interface ProgressMetrics {
  resumen: ProgressMetricsSummary;
  porComanda: ProgressByComanda[];
  porTrabajador: ProgressByWorker[];
  porRol: ProgressByRole[];
}
