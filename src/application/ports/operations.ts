import type {
  AdjuntoRecord,
  AuthUser,
  ClienteRecord,
  ComandaDetail,
  ComandaEstadoGeneral,
  ComandaSummary,
  CreateAdjuntoInput,
  CreateClienteInput,
  CreateComandaInput,
  CreateEmpleadoInput,
  CreateMaterialInput,
  CreateProyectoInput,
  EmpleadoSummary,
  LoginResult,
  MaterialRecord,
  ProgressMetrics,
  ProyectoRecord,
  PublicComandaView,
  RoleInfo,
  SesionEmpleadoRecord,
  UpdateEmpleadoInput,
  UpdateMaterialInput,
} from '../../domain/model/operations';

export type OperationsBackendMode = 'api' | 'demo';

export interface TokenStorePort {
  getToken(): string | null;
  setToken(token: string | null): void;
}

export interface AuthPort {
  verifyStaffAccessCode(code: string): Promise<void>;
  login(usuario: string, password: string): Promise<LoginResult>;
  logout(): Promise<void>;
  me(): Promise<AuthUser>;
}

export interface PublicTrackingPort {
  lookupByCodigo(codigo: string): Promise<PublicComandaView>;
}

export interface OperationsPort {
  listComandas(): Promise<ComandaSummary[]>;
  getComandaDetail(id: number): Promise<ComandaDetail>;
  createComanda(input: CreateComandaInput): Promise<ComandaDetail>;
  updateComandaEstado(
    comandaId: number,
    estadoGeneral: ComandaEstadoGeneral,
  ): Promise<ComandaDetail>;
  toggleChecklistItem(
    comandaId: number,
    checkId: number,
    completado: boolean,
  ): Promise<ComandaDetail>;
  addAdjunto(comandaId: number, input: CreateAdjuntoInput): Promise<AdjuntoRecord>;
  reopenEtapa(comandaId: number, etapaId: number, motivo?: string): Promise<ComandaDetail>;
  setModelo3d(comandaId: number, especificacion3dJson: string): Promise<ComandaDetail>;
}

export interface CatalogPort {
  listRoles(): Promise<RoleInfo[]>;
  listEmpleados(): Promise<EmpleadoSummary[]>;
  createEmpleado(input: CreateEmpleadoInput): Promise<EmpleadoSummary>;
  updateEmpleado(id: number, input: UpdateEmpleadoInput): Promise<EmpleadoSummary>;
  listSesiones(limit?: number): Promise<SesionEmpleadoRecord[]>;
  listClientes(): Promise<ClienteRecord[]>;
  createCliente(input: CreateClienteInput): Promise<ClienteRecord>;
  listProyectos(): Promise<ProyectoRecord[]>;
  createProyecto(input: CreateProyectoInput): Promise<ProyectoRecord>;
  listMateriales(): Promise<MaterialRecord[]>;
  createMaterial(input: CreateMaterialInput): Promise<MaterialRecord>;
  updateMaterial(id: number, input: UpdateMaterialInput): Promise<MaterialRecord>;
}

export interface MetricsPort {
  getProgressMetrics(): Promise<ProgressMetrics>;
}
