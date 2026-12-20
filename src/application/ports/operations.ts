import type {
  AdjuntoRecord,
  AuditoriaRecord,
  AuthUser,
  ClienteRecord,
  ComandaDetail,
  ComandaSummary,
  CreateAdjuntoInput,
  CreateClienteInput,
  CreateComandaInput,
  CreateMaterialInput,
  CreateProyectoInput,
  CreateTrabajadorInput,
  ItemStatus,
  LoginResult,
  MaterialRecord,
  ProgressMetrics,
  ProyectoRecord,
  PublicComandaView,
  RoleInfo,
  UpdateMaterialInput,
  UpdateTrabajadorInput,
  WorkerSummary,
} from '../../domain/model/operations';

export type OperationsBackendMode = 'api' | 'demo';

export interface TokenStorePort {
  getToken(): string | null;
  setToken(token: string | null): void;
}

export interface AuthPort {
  login(usuario: string, password: string): Promise<LoginResult>;
  logout(): Promise<void>;
  me(): Promise<AuthUser>;
}

export interface PublicTrackingPort {
  lookupByCodigo(codigo: string): Promise<PublicComandaView>;
}

export interface OperationsPort {
  listComandas(): Promise<ComandaSummary[]>;
  getComandaDetail(id: string): Promise<ComandaDetail>;
  createComanda(input: CreateComandaInput): Promise<ComandaDetail>;
  updateItemEstado(
    comandaId: string,
    itemId: string,
    estado: ItemStatus,
    nota?: string,
  ): Promise<ComandaDetail>;
  addAdjunto(comandaId: string, input: CreateAdjuntoInput): Promise<AdjuntoRecord>;
  listAuditoria(comandaId: string): Promise<AuditoriaRecord[]>;
}

export interface CatalogPort {
  listRoles(): Promise<RoleInfo[]>;
  listTrabajadores(): Promise<WorkerSummary[]>;
  createTrabajador(input: CreateTrabajadorInput): Promise<WorkerSummary>;
  updateTrabajador(id: string, input: UpdateTrabajadorInput): Promise<WorkerSummary>;
  listClientes(): Promise<ClienteRecord[]>;
  createCliente(input: CreateClienteInput): Promise<ClienteRecord>;
  listProyectos(): Promise<ProyectoRecord[]>;
  createProyecto(input: CreateProyectoInput): Promise<ProyectoRecord>;
  listMateriales(): Promise<MaterialRecord[]>;
  createMaterial(input: CreateMaterialInput): Promise<MaterialRecord>;
  updateMaterial(id: string, input: UpdateMaterialInput): Promise<MaterialRecord>;
}

export interface MetricsPort {
  getProgressMetrics(): Promise<ProgressMetrics>;
}
