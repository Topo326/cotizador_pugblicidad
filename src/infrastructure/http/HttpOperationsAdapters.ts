import type {
  AuthPort,
  CatalogPort,
  MetricsPort,
  OperationsPort,
  PublicTrackingPort,
  TokenStorePort,
} from '../../application/ports/operations';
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
import { ApiClient } from './ApiClient';

const DEFAULT_TOKEN_KEY = 'pugblicidad_ops_token_v2';

export class MemoryTokenStore implements TokenStorePort {
  private token: string | null = null;

  getToken(): string | null {
    return this.token;
  }

  setToken(token: string | null): void {
    this.token = token;
  }
}

export class LocalStorageTokenStore implements TokenStorePort {
  constructor(private readonly key: string = DEFAULT_TOKEN_KEY) {}

  getToken(): string | null {
    try {
      return localStorage.getItem(this.key);
    } catch {
      return null;
    }
  }

  setToken(token: string | null): void {
    try {
      if (token) localStorage.setItem(this.key, token);
      else localStorage.removeItem(this.key);
    } catch {
      // Ignore storage errors (private mode / SSR / Node tests)
    }
  }
}

export class HttpAuthAdapter implements AuthPort {
  constructor(private readonly api: ApiClient) {}

  async verifyStaffAccessCode(code: string): Promise<void> {
    await this.api.request<{ ok: boolean }>('/api/auth/verify-access-code', {
      method: 'POST',
      body: { code },
      auth: false,
    });
  }

  login(usuario: string, password: string): Promise<LoginResult> {
    return this.api.request<LoginResult>('/api/auth/login', {
      method: 'POST',
      body: { usuario, password },
      auth: false,
    });
  }

  async logout(): Promise<void> {
    await this.api.request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    });
  }

  async me(): Promise<AuthUser> {
    const res = await this.api.request<{ user: AuthUser }>('/api/auth/me', {
      method: 'GET',
    });
    return res.user;
  }
}

export class HttpPublicTrackingAdapter implements PublicTrackingPort {
  constructor(private readonly api: ApiClient) {}

  lookupByCodigo(codigo: string): Promise<PublicComandaView> {
    const encoded = encodeURIComponent(codigo.trim().toUpperCase());
    return this.api.request<PublicComandaView>(`/api/public/comandas/${encoded}`, {
      method: 'GET',
      auth: false,
    });
  }
}

export class HttpOperationsAdapter implements OperationsPort {
  constructor(private readonly api: ApiClient) {}

  listComandas(): Promise<ComandaSummary[]> {
    return this.api.request<ComandaSummary[]>('/api/comandas', { method: 'GET' });
  }

  getComandaDetail(id: number): Promise<ComandaDetail> {
    return this.api.request<ComandaDetail>(`/api/comandas/${id}`, {
      method: 'GET',
    });
  }

  createComanda(input: CreateComandaInput): Promise<ComandaDetail> {
    return this.api.request<ComandaDetail>('/api/comandas', {
      method: 'POST',
      body: input,
    });
  }

  updateComandaEstado(
    comandaId: number,
    estadoGeneral: ComandaEstadoGeneral,
  ): Promise<ComandaDetail> {
    return this.api.request<ComandaDetail>(`/api/comandas/${comandaId}/estado`, {
      method: 'PATCH',
      body: { estadoGeneral },
    });
  }

  toggleChecklistItem(
    comandaId: number,
    checkId: number,
    completado: boolean,
  ): Promise<ComandaDetail> {
    return this.api.request<ComandaDetail>(
      `/api/comandas/${comandaId}/checklist/${checkId}`,
      {
        method: 'PATCH',
        body: { completado },
      },
    );
  }

  addAdjunto(comandaId: number, input: CreateAdjuntoInput): Promise<AdjuntoRecord> {
    return this.api.request<AdjuntoRecord>(`/api/comandas/${comandaId}/adjuntos`, {
      method: 'POST',
      body: input,
    });
  }

  reopenEtapa(comandaId: number, etapaId: number, motivo?: string): Promise<ComandaDetail> {
    return this.api.request<ComandaDetail>(
      `/api/comandas/${comandaId}/etapas/${etapaId}/devolver`,
      { method: 'POST', body: motivo ? { motivo } : {} },
    );
  }

  setModelo3d(comandaId: number, especificacion3dJson: string): Promise<ComandaDetail> {
    return this.api.request<ComandaDetail>(`/api/comandas/${comandaId}/modelo3d`, {
      method: 'PATCH',
      body: { especificacion3dJson },
    });
  }
}

export class HttpCatalogAdapter implements CatalogPort {
  constructor(private readonly api: ApiClient) {}

  listRoles(): Promise<RoleInfo[]> {
    return this.api.request<RoleInfo[]>('/api/roles', { method: 'GET' });
  }

  listEmpleados(): Promise<EmpleadoSummary[]> {
    return this.api.request<EmpleadoSummary[]>('/api/empleados', { method: 'GET' });
  }

  createEmpleado(input: CreateEmpleadoInput): Promise<EmpleadoSummary> {
    return this.api.request<EmpleadoSummary>('/api/empleados', {
      method: 'POST',
      body: input,
    });
  }

  updateEmpleado(id: number, input: UpdateEmpleadoInput): Promise<EmpleadoSummary> {
    return this.api.request<EmpleadoSummary>(`/api/empleados/${id}`, {
      method: 'PATCH',
      body: input,
    });
  }

  listSesiones(limit?: number): Promise<SesionEmpleadoRecord[]> {
    const query = limit !== undefined ? `?limit=${encodeURIComponent(String(limit))}` : '';
    return this.api.request<SesionEmpleadoRecord[]>(`/api/sesiones${query}`, {
      method: 'GET',
    });
  }

  listClientes(): Promise<ClienteRecord[]> {
    return this.api.request<ClienteRecord[]>('/api/clientes', { method: 'GET' });
  }

  createCliente(input: CreateClienteInput): Promise<ClienteRecord> {
    return this.api.request<ClienteRecord>('/api/clientes', {
      method: 'POST',
      body: input,
    });
  }

  listProyectos(): Promise<ProyectoRecord[]> {
    return this.api.request<ProyectoRecord[]>('/api/proyectos', { method: 'GET' });
  }

  createProyecto(input: CreateProyectoInput): Promise<ProyectoRecord> {
    return this.api.request<ProyectoRecord>('/api/proyectos', {
      method: 'POST',
      body: input,
    });
  }

  listMateriales(): Promise<MaterialRecord[]> {
    return this.api.request<MaterialRecord[]>('/api/materiales', { method: 'GET' });
  }

  createMaterial(input: CreateMaterialInput): Promise<MaterialRecord> {
    return this.api.request<MaterialRecord>('/api/materiales', {
      method: 'POST',
      body: input,
    });
  }

  updateMaterial(id: number, input: UpdateMaterialInput): Promise<MaterialRecord> {
    return this.api.request<MaterialRecord>(`/api/materiales/${id}`, {
      method: 'PATCH',
      body: input,
    });
  }
}

export class HttpMetricsAdapter implements MetricsPort {
  constructor(private readonly api: ApiClient) {}

  getProgressMetrics(): Promise<ProgressMetrics> {
    return this.api.request<ProgressMetrics>('/api/metricas/avance', { method: 'GET' });
  }
}

export interface OperationsAdaptersBundle {
  tokenStore: TokenStorePort;
  auth: AuthPort;
  publicTracking: PublicTrackingPort;
  operations: OperationsPort;
  catalog: CatalogPort;
  metrics: MetricsPort;
  apiClient: ApiClient;
}

export function createHttpOperationsAdapters(baseUrl?: string): OperationsAdaptersBundle {
  // La sesión en modo API se mantiene vía cookie HttpOnly (pug_session);
  // el token en memoria evita exponer credenciales en localStorage (XSS).
  const tokenStore = new MemoryTokenStore();
  const apiClient = new ApiClient(baseUrl, tokenStore);
  return {
    tokenStore,
    apiClient,
    auth: new HttpAuthAdapter(apiClient),
    publicTracking: new HttpPublicTrackingAdapter(apiClient),
    operations: new HttpOperationsAdapter(apiClient),
    catalog: new HttpCatalogAdapter(apiClient),
    metrics: new HttpMetricsAdapter(apiClient),
  };
}
