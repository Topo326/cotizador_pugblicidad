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
import type {
  AuthPort,
  CatalogPort,
  MetricsPort,
  OperationsPort,
  PublicTrackingPort,
  TokenStorePort,
} from '../ports/operations';

export class LoginUser {
  constructor(
    private readonly auth: AuthPort,
    private readonly tokenStore: TokenStorePort,
  ) {}

  async execute(usuario: string, password: string): Promise<LoginResult> {
    const result = await this.auth.login(usuario.trim(), password);
    this.tokenStore.setToken(result.token);
    return result;
  }
}

export class LogoutUser {
  constructor(
    private readonly auth: AuthPort,
    private readonly tokenStore: TokenStorePort,
  ) {}

  async execute(): Promise<void> {
    try {
      await this.auth.logout();
    } finally {
      this.tokenStore.setToken(null);
    }
  }
}

export class RestoreSession {
  constructor(
    private readonly auth: AuthPort,
    private readonly tokenStore: TokenStorePort,
  ) {}

  async execute(): Promise<AuthUser | null> {
    if (!this.tokenStore.getToken()) return null;
    try {
      return await this.auth.me();
    } catch {
      this.tokenStore.setToken(null);
      return null;
    }
  }
}

export class LookupPublicComanda {
  constructor(private readonly tracking: PublicTrackingPort) {}

  execute(codigo: string): Promise<PublicComandaView> {
    return this.tracking.lookupByCodigo(codigo.trim().toUpperCase());
  }
}

export class ListComandas {
  constructor(private readonly ops: OperationsPort) {}

  execute(): Promise<ComandaSummary[]> {
    return this.ops.listComandas();
  }
}

export class GetComandaDetail {
  constructor(private readonly ops: OperationsPort) {}

  execute(id: string): Promise<ComandaDetail> {
    return this.ops.getComandaDetail(id);
  }
}

export class CreateComanda {
  constructor(private readonly ops: OperationsPort) {}

  execute(input: CreateComandaInput): Promise<ComandaDetail> {
    return this.ops.createComanda(input);
  }
}

export class UpdateComandaItemStatus {
  constructor(private readonly ops: OperationsPort) {}

  execute(
    comandaId: string,
    itemId: string,
    estado: ItemStatus,
    nota?: string,
  ): Promise<ComandaDetail> {
    return this.ops.updateItemEstado(comandaId, itemId, estado, nota);
  }
}

export class AddComandaAttachment {
  constructor(private readonly ops: OperationsPort) {}

  execute(comandaId: string, input: CreateAdjuntoInput): Promise<AdjuntoRecord> {
    return this.ops.addAdjunto(comandaId, input);
  }
}

export class ListComandaAudit {
  constructor(private readonly ops: OperationsPort) {}

  execute(comandaId: string): Promise<AuditoriaRecord[]> {
    return this.ops.listAuditoria(comandaId);
  }
}

export class GetProgressMetrics {
  constructor(private readonly metrics: MetricsPort) {}

  execute(): Promise<ProgressMetrics> {
    return this.metrics.getProgressMetrics();
  }
}

export interface CatalogSnapshot {
  roles: RoleInfo[];
  clientes: ClienteRecord[];
  proyectos: ProyectoRecord[];
  materiales: MaterialRecord[];
  trabajadores?: WorkerSummary[];
}

export class ListCatalog {
  constructor(private readonly catalog: CatalogPort) {}

  async execute(includeWorkers = false): Promise<CatalogSnapshot> {
    const [roles, clientes, proyectos, materiales] = await Promise.all([
      this.catalog.listRoles(),
      this.catalog.listClientes(),
      this.catalog.listProyectos(),
      this.catalog.listMateriales(),
    ]);

    if (!includeWorkers) {
      return { roles, clientes, proyectos, materiales };
    }

    const trabajadores = await this.catalog.listTrabajadores();
    return { roles, clientes, proyectos, materiales, trabajadores };
  }
}

export class CreateCliente {
  constructor(private readonly catalog: CatalogPort) {}

  execute(input: CreateClienteInput): Promise<ClienteRecord> {
    return this.catalog.createCliente(input);
  }
}

export class CreateProyecto {
  constructor(private readonly catalog: CatalogPort) {}

  execute(input: CreateProyectoInput): Promise<ProyectoRecord> {
    return this.catalog.createProyecto(input);
  }
}

export class SaveMaterial {
  constructor(private readonly catalog: CatalogPort) {}

  create(input: CreateMaterialInput): Promise<MaterialRecord> {
    return this.catalog.createMaterial(input);
  }

  update(id: string, input: UpdateMaterialInput): Promise<MaterialRecord> {
    return this.catalog.updateMaterial(id, input);
  }
}

export class SaveTrabajador {
  constructor(private readonly catalog: CatalogPort) {}

  create(input: CreateTrabajadorInput): Promise<WorkerSummary> {
    return this.catalog.createTrabajador(input);
  }

  update(id: string, input: UpdateTrabajadorInput): Promise<WorkerSummary> {
    return this.catalog.updateTrabajador(id, input);
  }
}
