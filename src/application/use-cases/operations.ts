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
import type {
  AuthPort,
  CatalogPort,
  MetricsPort,
  OperationsPort,
  PublicTrackingPort,
  TokenStorePort,
} from '../ports/operations';

export class VerifyStaffAccessCode {
  constructor(private readonly auth: AuthPort) {}

  execute(code: string): Promise<void> {
    return this.auth.verifyStaffAccessCode(code.trim());
  }
}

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

  execute(id: number): Promise<ComandaDetail> {
    return this.ops.getComandaDetail(id);
  }
}

export class CreateComanda {
  constructor(private readonly ops: OperationsPort) {}

  execute(input: CreateComandaInput): Promise<ComandaDetail> {
    return this.ops.createComanda(input);
  }
}

export class UpdateComandaEstado {
  constructor(private readonly ops: OperationsPort) {}

  execute(comandaId: number, estadoGeneral: ComandaEstadoGeneral): Promise<ComandaDetail> {
    return this.ops.updateComandaEstado(comandaId, estadoGeneral);
  }
}

export class ToggleChecklistItem {
  constructor(private readonly ops: OperationsPort) {}

  execute(comandaId: number, checkId: number, completado: boolean): Promise<ComandaDetail> {
    return this.ops.toggleChecklistItem(comandaId, checkId, completado);
  }
}

export class ReopenComandaEtapa {
  constructor(private readonly ops: OperationsPort) {}

  execute(comandaId: number, etapaId: number, motivo?: string): Promise<ComandaDetail> {
    return this.ops.reopenEtapa(comandaId, etapaId, motivo);
  }
}

export class SetComandaModelo3d {
  constructor(private readonly ops: OperationsPort) {}

  execute(comandaId: number, especificacion3dJson: string): Promise<ComandaDetail> {
    return this.ops.setModelo3d(comandaId, especificacion3dJson);
  }
}

export class AddComandaAttachment {
  constructor(private readonly ops: OperationsPort) {}

  execute(comandaId: number, input: CreateAdjuntoInput): Promise<AdjuntoRecord> {
    return this.ops.addAdjunto(comandaId, input);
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
  empleados?: EmpleadoSummary[];
}

export class ListCatalog {
  constructor(private readonly catalog: CatalogPort) {}

  async execute(includeEmpleados = false): Promise<CatalogSnapshot> {
    const [roles, clientes, proyectos, materiales] = await Promise.all([
      this.catalog.listRoles(),
      this.catalog.listClientes(),
      this.catalog.listProyectos(),
      this.catalog.listMateriales(),
    ]);

    if (!includeEmpleados) {
      return { roles, clientes, proyectos, materiales };
    }

    const empleados = await this.catalog.listEmpleados();
    return { roles, clientes, proyectos, materiales, empleados };
  }
}

export class ListEmpleados {
  constructor(private readonly catalog: CatalogPort) {}

  execute(): Promise<EmpleadoSummary[]> {
    return this.catalog.listEmpleados();
  }
}

export class CreateEmpleado {
  constructor(private readonly catalog: CatalogPort) {}

  execute(input: CreateEmpleadoInput): Promise<EmpleadoSummary> {
    return this.catalog.createEmpleado(input);
  }
}

export class UpdateEmpleado {
  constructor(private readonly catalog: CatalogPort) {}

  execute(id: number, input: UpdateEmpleadoInput): Promise<EmpleadoSummary> {
    return this.catalog.updateEmpleado(id, input);
  }
}

export class ListSesiones {
  constructor(private readonly catalog: CatalogPort) {}

  execute(limit?: number): Promise<SesionEmpleadoRecord[]> {
    return this.catalog.listSesiones(limit);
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

  update(id: number, input: UpdateMaterialInput): Promise<MaterialRecord> {
    return this.catalog.updateMaterial(id, input);
  }
}
