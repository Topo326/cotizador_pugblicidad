/**
 * Tipos puros de dominio para el módulo operativo de Agencia Pugblicidad
 * (ERD oficial de 12 tablas con IDs enteros y 10 roles incluyendo Corte Láser).
 *
 * NO importa capas externas ni frameworks.
 */

export type RoleCode =
  | 'administrador'
  | 'atencion_cliente'
  | 'disenador'
  | 'plotter'
  | 'corte_laser'
  | 'dtf'
  | 'fabricador'
  | 'armador'
  | 'ayudante_auxiliar'
  | 'instalador';

export interface RoleInfo {
  id: number;
  codigo: RoleCode;
  nombre: string;
  descripcion: string | null;
  esAdmin: boolean;
  puedeCrearComandas: boolean;
  puedeVerCostos: boolean;
}

export interface EmpleadoSummary {
  id: number;
  rolId: number;
  rolCodigo: RoleCode;
  rolNombre: string;
  nombre: string;
  usuario: string;
  activo: boolean;
  createdAt: string;
}

export interface AuthUser {
  id: number;
  rolId: number;
  rolCodigo: RoleCode;
  rolNombre: string;
  nombre: string;
  usuario: string;
  esAdmin: boolean;
  puedeCrearComandas: boolean;
  puedeVerCostos: boolean;
  activo: boolean;
}

export interface LoginResult {
  token: string;
  loginAt: string;
  expiresAt: string;
  user: AuthUser;
}

export interface SesionEmpleadoRecord {
  id: number;
  empleadoId: number;
  empleadoNombre: string;
  empleadoUsuario: string;
  rolNombre: string;
  rolCodigo: RoleCode;
  loginAt: string;
  logoutAt: string | null;
  expiresAt: string;
  activa: boolean;
}

export type ComandaEstadoGeneral =
  | 'pendiente'
  | 'en_proceso'
  | 'completada'
  | 'entregada';

export type EtapaEstado = 'pendiente' | 'en_proceso' | 'completada';

export type AdjuntoTipo = 'diseno' | 'referencia' | 'comprobante';

export interface ClienteRecord {
  id: number;
  nombre: string;
  documento?: string | null;
  telefono?: string | null;
  email?: string | null;
  createdAt: string;
}

export interface ProyectoRecord {
  id: number;
  clienteId: number;
  clienteNombre: string;
  nombre: string;
  descripcion: string | null;
  createdAt: string;
}

export interface MaterialRecord {
  id: number;
  nombre: string;
  unidad: string;
  costoUnitarioActual?: number;
  activo: boolean;
}

export interface ComandaProductItem {
  id: number;
  comandaId: number;
  producto: string;
  medida: string | null;
  cantidad: number;
  especificaciones: string | null;
}

export interface ComandaChecklistItem {
  id: number;
  etapaId: number;
  descripcion: string;
  completado: boolean;
  completadoPor: number | null;
  completadoPorNombre: string | null;
  completadoAt: string | null;
}

export interface ComandaEtapaRecord {
  id: number;
  comandaId: number;
  rolId: number;
  rolCodigo: RoleCode;
  rolNombre: string;
  nombreEtapa: string;
  orden: number;
  estado: EtapaEstado;
  iniciadaAt: string | null;
  completadaAt: string | null;
  checksTotal: number;
  checksCompletados: number;
  checklist: ComandaChecklistItem[];
}

export interface ComandaMaterialRecord {
  id: number;
  comandaId: number;
  materialId: number;
  materialNombre: string;
  unidad: string;
  cantidad: number;
  costoUnitarioSnapshot?: number;
  subtotalSnapshot?: number;
}

export interface AdjuntoRecord {
  id: number;
  comandaId: number;
  nombreArchivo: string;
  urlExterna: string;
  tipo: AdjuntoTipo;
  subidoPor: number | null;
  subidoPorNombre: string | null;
  createdAt: string;
}

export interface ComandaSummary {
  id: number;
  codigoComanda: string;
  proyectoId: number;
  proyectoNombre: string;
  clienteId: number;
  clienteNombre: string;
  estadoGeneral: ComandaEstadoGeneral;
  notasInternas: string | null;
  itemsResumen: string;
  progresoPct: number;
  etapasTotal: number;
  etapasCompletadas: number;
  checksTotal: number;
  checksCompletados: number;
  costoMaterialesUsd?: number;
  margenPct?: number;
  precioVentaUsd?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ComandaDetail extends ComandaSummary {
  especificacion3dJson: string | null;
  items: ComandaProductItem[];
  etapas: ComandaEtapaRecord[];
  materiales: ComandaMaterialRecord[];
  adjuntos: AdjuntoRecord[];
}

export interface PublicComandaProductItem {
  id: number;
  producto: string;
  medida: string | null;
  cantidad: number;
  especificaciones: string | null;
}

export interface PublicComandaChecklistItem {
  descripcion: string;
  completado: boolean;
  completadoAt: string | null;
}

export interface PublicComandaEtapa {
  id: number;
  orden: number;
  nombreEtapa: string;
  estado: EtapaEstado;
  iniciadaAt: string | null;
  completadaAt: string | null;
  checksTotal: number;
  checksCompletados: number;
  checklist: PublicComandaChecklistItem[];
}

export interface PublicComandaAdjunto {
  nombreArchivo: string;
  urlExterna: string;
  tipo: 'diseno' | 'referencia';
  createdAt: string;
}

export interface PublicComandaView {
  codigoComanda: string;
  estadoGeneral: ComandaEstadoGeneral;
  progresoPct: number;
  proyectoNombre: string;
  clienteNombre: string;
  createdAt: string;
  updatedAt: string;
  especificacion3dJson: string | null;
  items: PublicComandaProductItem[];
  etapas: PublicComandaEtapa[];
  adjuntos: PublicComandaAdjunto[];
}

export interface CreateComandaProductItemInput {
  producto: string;
  medida?: string | null;
  cantidad?: number;
  especificaciones?: string | null;
}

export interface CreateComandaEtapaInput {
  rolId?: number;
  rolCodigo?: RoleCode;
  nombreEtapa: string;
  orden?: number;
  checklist?: string[];
}

export interface CreateComandaMaterialInput {
  materialId: number;
  cantidad: number;
}

export interface CreateAdjuntoInput {
  nombreArchivo: string;
  urlExterna: string;
  tipo: AdjuntoTipo;
}

export interface CreateComandaInput {
  proyectoId: number;
  clienteId?: number;
  notasInternas?: string | null;
  especificacion3dJson?: string | null;
  margenPct?: number;
  precioVentaUsd?: number;
  items?: CreateComandaProductItemInput[];
  etapas?: CreateComandaEtapaInput[];
  materiales?: CreateComandaMaterialInput[];
  adjuntos?: CreateAdjuntoInput[];
}

export interface CreateClienteInput {
  nombre: string;
  documento?: string | null;
  telefono?: string | null;
  email?: string | null;
}

export interface CreateProyectoInput {
  clienteId: number;
  nombre: string;
  descripcion?: string | null;
}

export interface CreateMaterialInput {
  nombre: string;
  unidad: string;
  costoUnitarioActual: number;
  activo?: boolean;
}

export interface UpdateMaterialInput {
  nombre?: string;
  unidad?: string;
  costoUnitarioActual?: number;
  activo?: boolean;
}

export interface CreateEmpleadoInput {
  nombre: string;
  usuario: string;
  password: string;
  rolId?: number;
  rolCodigo?: RoleCode;
  activo?: boolean;
}

export interface UpdateEmpleadoInput {
  nombre?: string;
  password?: string;
  rolId?: number;
  rolCodigo?: RoleCode;
  activo?: boolean;
}

export interface ProgressMetricsSummary {
  totalComandas: number;
  comandasEnProceso: number;
  comandasCompletadas: number;
  comandasEntregadas: number;
  progresoPromedioPct: number;
  totalEtapas: number;
  etapasCompletadas: number;
  totalChecks: number;
  checksCompletados: number;
}

export interface ProgressByComanda {
  id: number;
  codigoComanda: string;
  proyectoNombre: string;
  clienteNombre: string;
  estadoGeneral: ComandaEstadoGeneral;
  itemsResumen: string;
  progresoPct: number;
  etapasTotal: number;
  etapasCompletadas: number;
  checksTotal: number;
  checksCompletados: number;
  costoMaterialesUsd: number;
  precioVentaUsd: number;
  updatedAt: string;
}

export interface ProgressByEmpleado {
  empleadoId: number;
  nombre: string;
  usuario: string;
  rolCodigo: RoleCode;
  rolNombre: string;
  activo: boolean;
  checksCompletados: number;
  etapasDeSuRol: number;
  ultimoLoginAt: string | null;
  sesionActiva: boolean;
}

export interface ProgressByRole {
  rolCodigo: RoleCode;
  rolNombre: string;
  etapasTotal: number;
  etapasCompletadas: number;
  etapasEnProceso: number;
  checksTotal: number;
  checksCompletados: number;
  progresoPct: number;
}

export interface ProgressMetrics {
  resumen: ProgressMetricsSummary;
  porComanda: ProgressByComanda[];
  porEmpleado: ProgressByEmpleado[];
  porRol: ProgressByRole[];
}
