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
  AttachmentProvider,
  AttachmentType,
  AuditoriaRecord,
  AuthUser,
  ClienteRecord,
  ComandaDetail,
  ComandaItemRecord,
  ComandaMaterialRecord,
  ComandaPriority,
  ComandaStatus,
  ComandaSummary,
  ComandaTipoTrabajo,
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
  ProyectoEstado,
  ProyectoRecord,
  PublicComandaView,
  RoleCode,
  RoleInfo,
  UpdateMaterialInput,
  UpdateTrabajadorInput,
  WorkerSummary,
} from '../../domain/model/operations';
import { ApiError } from '../http/ApiClient';

const DEMO_STORAGE_KEY = 'pugblicidad_demo_ops_db_v1';
const DEMO_TOKEN_KEY = 'pugblicidad_demo_ops_token_v1';
const SEED_NOW = '2026-12-20T15:00:00.000Z';

interface StoredWorker extends WorkerSummary {
  passwordHash: string;
}

interface StoredSession {
  token: string;
  trabajadorId: string;
  expiresAt: string;
  revokedAt: string | null;
}

interface StoredComanda {
  id: string;
  codigo: string;
  proyectoId: string;
  clienteId: string;
  titulo: string;
  tipoTrabajo: ComandaTipoTrabajo;
  estado: ComandaStatus;
  prioridad: ComandaPriority;
  especificacion3dJson: string | null;
  resumenPublico: string | null;
  notasInternas: string | null;
  costoDirectoUsd: number;
  margenPct: number;
  precioVentaUsd: number;
  progresoPct: number;
  fechaEntregaEstimada: string | null;
  creadoPor: string | null;
  creadoEn: string;
  actualizadoEn: string;
}

interface StoredComandaItem {
  id: string;
  comandaId: string;
  orden: number;
  titulo: string;
  descripcion: string | null;
  rolId: string;
  trabajadorAsignadoId: string | null;
  estado: ItemStatus;
  visibleCliente: boolean;
  actualizadoPor: string | null;
  completadoEn: string | null;
  actualizadoEn: string;
}

interface StoredComandaMaterial {
  id: string;
  comandaId: string;
  materialId: string;
  materialNombreSnapshot: string;
  unidadSnapshot: string;
  cantidad: number;
  costoUnitarioSnapshotUsd: number;
  subtotalSnapshotUsd: number;
  creadoEn: string;
}

interface StoredAdjunto {
  id: string;
  proyectoId: string | null;
  comandaId: string | null;
  nombre: string;
  url: string;
  proveedor: AttachmentProvider;
  tipo: AttachmentType;
  visibleCliente: boolean;
  subidoPor: string | null;
  creadoEn: string;
}

interface StoredAuditoria {
  id: string;
  comandaId: string;
  itemId: string | null;
  actorTrabajadorId: string | null;
  actorRolCodigo: string;
  accion: string;
  estadoAnterior: string | null;
  estadoNuevo: string | null;
  detalle: string | null;
  creadoEn: string;
}

interface StoredCliente {
  id: string;
  nombre: string;
  empresa: string | null;
  telefono: string | null;
  email: string | null;
  notasInternas: string | null;
  creadoEn: string;
}

interface StoredProyecto {
  id: string;
  clienteId: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  estado: ProyectoEstado;
  fechaEntregaEstimada: string | null;
  creadoPor: string | null;
  creadoEn: string;
}

interface StoredMaterial {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string;
  unidad: string;
  costoUnitarioUsd: number;
  activo: boolean;
  actualizadoEn: string;
}

interface DemoDatabaseState {
  roles: RoleInfo[];
  trabajadores: StoredWorker[];
  sesiones: StoredSession[];
  clientes: StoredCliente[];
  proyectos: StoredProyecto[];
  materiales: StoredMaterial[];
  comandas: StoredComanda[];
  comandaItems: StoredComandaItem[];
  comandaMateriales: StoredComandaMaterial[];
  adjuntos: StoredAdjunto[];
  auditoria: StoredAuditoria[];
}

function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

function demoHash(plain: string): string {
  // Hash determinístico ligero solo para modo demo estático (localStorage).
  let h1 = 0xdeadbeef ^ plain.length;
  let h2 = 0x41c6ce57 ^ plain.length;
  for (let i = 0; i < plain.length; i += 1) {
    const ch = plain.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `demo$${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function validateHttpUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ApiError(400, 'La URL del adjunto no es válida.', 'BAD_REQUEST');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ApiError(400, 'La URL del adjunto debe iniciar con https:// o http://.', 'BAD_REQUEST');
  }
  return parsed.toString();
}

const ROLE_IDS = {
  administrador: '10000000-0000-4000-8000-000000000001',
  atencion_cliente: '10000000-0000-4000-8000-000000000002',
  disenador: '10000000-0000-4000-8000-000000000003',
  plotter: '10000000-0000-4000-8000-000000000004',
  dtf: '10000000-0000-4000-8000-000000000005',
  fabricador: '10000000-0000-4000-8000-000000000006',
  armador: '10000000-0000-4000-8000-000000000007',
  ayudante_auxiliar: '10000000-0000-4000-8000-000000000008',
  instalador: '10000000-0000-4000-8000-000000000009',
} as const;

const WORKER_IDS = {
  admin: '20000000-0000-4000-8000-000000000001',
  atencion: '20000000-0000-4000-8000-000000000002',
  disenador: '20000000-0000-4000-8000-000000000003',
  plotter: '20000000-0000-4000-8000-000000000004',
  dtf: '20000000-0000-4000-8000-000000000005',
  fabricador: '20000000-0000-4000-8000-000000000006',
  armador: '20000000-0000-4000-8000-000000000007',
  auxiliar: '20000000-0000-4000-8000-000000000008',
  auxiliar2: '20000000-0000-4000-8000-000000000009',
  instalador: '20000000-0000-4000-8000-000000000010',
} as const;

const CLIENT_IDS = {
  cafeCentral: '30000000-0000-4000-8000-000000000001',
  boutiqueNova: '30000000-0000-4000-8000-000000000002',
} as const;

const PROJECT_IDS = {
  cafeCentral: '40000000-0000-4000-8000-000000000001',
  boutiqueNova: '40000000-0000-4000-8000-000000000002',
} as const;

const COMANDA_IDS = {
  cafeFachada: '60000000-0000-4000-8000-000000000001',
  novaPack: '60000000-0000-4000-8000-000000000002',
} as const;

const CAFE_CENTRAL_SPEC_3D = {
  jobType: 'fachada',
  text: 'CAFE CENTRAL',
  widthCm: 400,
  heightCm: 120,
  depthCm: 7,
  floorCm: 260,
  acmColor: '#1D4ED8',
  marqueeColor: '#FF6B00',
  hasMarquee: true,
  marqueeAdvCm: 45,
  frontMaterial: 'acrilico',
  frontColor: '#FFFFFF',
  sideColor: '#27272A',
  led: {
    mode: 'both',
    wattsPerModule: 1.5,
    colorKey: 'warm',
    colorHex: '#ffd27d',
    colorLabel: 'Blanco Cálido',
  },
  psuPreference: 'auto',
  floodlights: {
    enabled: true,
    mode: 'auto',
    manualQty: 3,
    watts: 30,
    tone: 'warm',
  },
  includeInstall: true,
  includeDesign: true,
  svg: null,
  svgForceColor: true,
};

function createDemoSeedState(): DemoDatabaseState {
  const roles: RoleInfo[] = [
    {
      id: ROLE_IDS.administrador,
      codigo: 'administrador',
      nombre: 'Administrador',
      descripcion: 'Control total del taller, costos, usuarios, proyectos y comandas.',
      esAdmin: true,
      puedeCrearComandas: true,
      puedeVerCostos: true,
      ordenFlujo: 0,
      creadoEn: SEED_NOW,
    },
    {
      id: ROLE_IDS.atencion_cliente,
      codigo: 'atencion_cliente',
      nombre: 'Atención al cliente',
      descripcion: 'Recepción de pedidos, creación de comandas, coordinación y entrega.',
      esAdmin: false,
      puedeCrearComandas: true,
      puedeVerCostos: false,
      ordenFlujo: 1,
      creadoEn: SEED_NOW,
    },
    {
      id: ROLE_IDS.disenador,
      codigo: 'disenador',
      nombre: 'Diseñador',
      descripcion: 'Diseño gráfico, vectorización 1:1 y preparación de artes finales.',
      esAdmin: false,
      puedeCrearComandas: false,
      puedeVerCostos: false,
      ordenFlujo: 2,
      creadoEn: SEED_NOW,
    },
    {
      id: ROLE_IDS.plotter,
      codigo: 'plotter',
      nombre: 'Plotter',
      descripcion: 'Impresión y corte de banners, viniles, stickers y pendones.',
      esAdmin: false,
      puedeCrearComandas: false,
      puedeVerCostos: false,
      ordenFlujo: 3,
      creadoEn: SEED_NOW,
    },
    {
      id: ROLE_IDS.dtf,
      codigo: 'dtf',
      nombre: 'DTF',
      descripcion: 'Impresión textil DTF, curado y estampado por metro.',
      esAdmin: false,
      puedeCrearComandas: false,
      puedeVerCostos: false,
      ordenFlujo: 4,
      creadoEn: SEED_NOW,
    },
    {
      id: ROLE_IDS.fabricador,
      codigo: 'fabricador',
      nombre: 'Fabricador',
      descripcion: 'Corte CNC/láser, herrería, bastidores y fabricación de piezas.',
      esAdmin: false,
      puedeCrearComandas: false,
      puedeVerCostos: false,
      ordenFlujo: 5,
      creadoEn: SEED_NOW,
    },
    {
      id: ROLE_IDS.armador,
      codigo: 'armador',
      nombre: 'Armador',
      descripcion: 'Ensamble de letras corpóreas, fajas 3D, módulos LED y fuentes 12V.',
      esAdmin: false,
      puedeCrearComandas: false,
      puedeVerCostos: false,
      ordenFlujo: 6,
      creadoEn: SEED_NOW,
    },
    {
      id: ROLE_IDS.ayudante_auxiliar,
      codigo: 'ayudante_auxiliar',
      nombre: 'Ayudante auxiliar',
      descripcion: 'Apoyo general de taller, acabados, limpieza, embalaje y logística.',
      esAdmin: false,
      puedeCrearComandas: false,
      puedeVerCostos: false,
      ordenFlujo: 7,
      creadoEn: SEED_NOW,
    },
    {
      id: ROLE_IDS.instalador,
      codigo: 'instalador',
      nombre: 'Instalador',
      descripcion: 'Montaje en sitio, nivelación, conexión eléctrica y entrega final.',
      esAdmin: false,
      puedeCrearComandas: false,
      puedeVerCostos: false,
      ordenFlujo: 8,
      creadoEn: SEED_NOW,
    },
  ];

  const roleById = new Map(roles.map((r) => [r.id, r]));

  const workerSpecs: Array<{
    id: string;
    nombre: string;
    usuario: string;
    email: string;
    password: string;
    rolId: string;
  }> = [
    { id: WORKER_IDS.admin, nombre: 'Admin Pugblicidad', usuario: 'admin', email: 'admin@agenciapugblicidad.com', password: 'Admin123!', rolId: ROLE_IDS.administrador },
    { id: WORKER_IDS.atencion, nombre: 'Valeria Gómez', usuario: 'atencion', email: 'atencion@agenciapugblicidad.com', password: 'Taller123!', rolId: ROLE_IDS.atencion_cliente },
    { id: WORKER_IDS.disenador, nombre: 'Camila Rojas', usuario: 'disenador', email: 'disenador@agenciapugblicidad.com', password: 'Taller123!', rolId: ROLE_IDS.disenador },
    { id: WORKER_IDS.plotter, nombre: 'Diego Morales', usuario: 'plotter', email: 'plotter@agenciapugblicidad.com', password: 'Taller123!', rolId: ROLE_IDS.plotter },
    { id: WORKER_IDS.dtf, nombre: 'Sofía Mendoza', usuario: 'dtf', email: 'dtf@agenciapugblicidad.com', password: 'Taller123!', rolId: ROLE_IDS.dtf },
    { id: WORKER_IDS.fabricador, nombre: 'Carlos Herrera', usuario: 'fabricador', email: 'fabricador@agenciapugblicidad.com', password: 'Taller123!', rolId: ROLE_IDS.fabricador },
    { id: WORKER_IDS.armador, nombre: 'Miguel Ángel Torres', usuario: 'armador', email: 'armador@agenciapugblicidad.com', password: 'Taller123!', rolId: ROLE_IDS.armador },
    { id: WORKER_IDS.auxiliar, nombre: 'Luis Pérez', usuario: 'auxiliar', email: 'auxiliar@agenciapugblicidad.com', password: 'Taller123!', rolId: ROLE_IDS.ayudante_auxiliar },
    { id: WORKER_IDS.auxiliar2, nombre: 'Auxiliar 2 (Plaza por confirmar)', usuario: 'auxiliar2', email: 'auxiliar2@agenciapugblicidad.com', password: 'Taller123!', rolId: ROLE_IDS.ayudante_auxiliar },
    { id: WORKER_IDS.instalador, nombre: 'Andrés Salazar', usuario: 'instalador', email: 'instalador@agenciapugblicidad.com', password: 'Taller123!', rolId: ROLE_IDS.instalador },
  ];

  const trabajadores: StoredWorker[] = workerSpecs.map((w) => {
    const role = roleById.get(w.rolId)!;
    return {
      id: w.id,
      nombre: w.nombre,
      usuario: w.usuario,
      email: w.email,
      passwordHash: demoHash(w.password),
      rolId: role.id,
      rolCodigo: role.codigo,
      rolNombre: role.nombre,
      activo: true,
      creadoEn: SEED_NOW,
      actualizadoEn: SEED_NOW,
    };
  });

  const materiales: StoredMaterial[] = [
    { id: '50000000-0000-4000-8000-000000000001', codigo: 'MAT-ALUCOBOND', nombre: 'Alucobond', categoria: 'laminas', unidad: 'm2', costoUnitarioUsd: 48, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000002', codigo: 'MAT-ACRILICO', nombre: 'Acrílico 3-5mm', categoria: 'laminas', unidad: 'm2', costoUnitarioUsd: 58, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000003', codigo: 'MAT-ACERO', nombre: 'Acero / Espejo', categoria: 'laminas', unidad: 'm2', costoUnitarioUsd: 78, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000004', codigo: 'MAT-PVC', nombre: 'PVC / Base', categoria: 'laminas', unidad: 'm2', costoUnitarioUsd: 36, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000005', codigo: 'MAT-FAJA', nombre: 'Faja lineal', categoria: 'perfiles', unidad: 'm', costoUnitarioUsd: 14, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000006', codigo: 'MAT-BASTIDOR', nombre: 'Bastidor metálico', categoria: 'estructura', unidad: 'm2', costoUnitarioUsd: 32, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000007', codigo: 'MAT-NEON-FLEX', nombre: 'Neón Flex 12V', categoria: 'iluminacion', unidad: 'm', costoUnitarioUsd: 18, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000008', codigo: 'MAT-LED-MOD', nombre: 'Módulo LED 12V 1.5W', categoria: 'electricidad', unidad: 'und', costoUnitarioUsd: 0.65, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000009', codigo: 'MAT-PSU-20A', nombre: 'Fuente 12V 20A', categoria: 'electricidad', unidad: 'und', costoUnitarioUsd: 36, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000010', codigo: 'MAT-REFLECTOR-30W', nombre: 'Reflector LED 30W', categoria: 'electricidad', unidad: 'und', costoUnitarioUsd: 18, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000011', codigo: 'MAT-LONA-13OZ', nombre: 'Lona Banner 13oz', categoria: 'impresion', unidad: 'm2', costoUnitarioUsd: 12, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000012', codigo: 'MAT-VINIL-STICKER', nombre: 'Vinil Adhesivo Sticker', categoria: 'impresion', unidad: 'm2', costoUnitarioUsd: 16, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000013', codigo: 'MAT-DTF-METRO', nombre: 'Impresión DTF Textil (metro)', categoria: 'textil', unidad: 'm', costoUnitarioUsd: 15, activo: true, actualizadoEn: SEED_NOW },
    { id: '50000000-0000-4000-8000-000000000014', codigo: 'MAT-PENDON-ROLLUP', nombre: 'Estructura Pendón Roll-up', categoria: 'exhibidores', unidad: 'und', costoUnitarioUsd: 28, activo: true, actualizadoEn: SEED_NOW },
  ];

  const clientes: StoredCliente[] = [
    {
      id: CLIENT_IDS.cafeCentral,
      nombre: 'Café Central C.A.',
      empresa: 'Grupo Gastronómico Central',
      telefono: '+58 412 555 0101',
      email: 'gerencia@cafecentral.example.com',
      notasInternas: 'Cliente recurrente. Horario de instalación preferible antes de las 9:00 AM.',
      creadoEn: SEED_NOW,
    },
    {
      id: CLIENT_IDS.boutiqueNova,
      nombre: 'Boutique Nova S.A.',
      empresa: 'Inversiones Nova Retail',
      telefono: '+58 414 555 0202',
      email: 'marketing@boutiquenova.example.com',
      notasInternas: 'Campaña de apertura de tienda en centro comercial.',
      creadoEn: SEED_NOW,
    },
  ];

  const proyectos: StoredProyecto[] = [
    {
      id: PROJECT_IDS.cafeCentral,
      clienteId: CLIENT_IDS.cafeCentral,
      codigo: 'PRY-2026-0001',
      nombre: 'Renovación Fachada Café Central',
      descripcion: 'Revestimiento exterior en Alucobond azul con letras corpóreas iluminadas y marquesina naranja.',
      estado: 'en_produccion',
      fechaEntregaEstimada: '2026-12-28T18:00:00.000Z',
      creadoPor: WORKER_IDS.admin,
      creadoEn: SEED_NOW,
    },
    {
      id: PROJECT_IDS.boutiqueNova,
      clienteId: CLIENT_IDS.boutiqueNova,
      codigo: 'PRY-2026-0002',
      nombre: 'Campaña Inauguración Boutique Nova',
      descripcion: 'Material POP de inauguración: banners, pendones roll-up, stickers troquelados y uniformes DTF.',
      estado: 'en_produccion',
      fechaEntregaEstimada: '2026-12-27T18:00:00.000Z',
      creadoPor: WORKER_IDS.atencion,
      creadoEn: SEED_NOW,
    },
  ];

  const makeMatSnap = (id: string, comandaId: string, matIdx: number, qty: number): StoredComandaMaterial => {
    const mat = materiales[matIdx]!;
    return {
      id,
      comandaId,
      materialId: mat.id,
      materialNombreSnapshot: mat.nombre,
      unidadSnapshot: mat.unidad,
      cantidad: qty,
      costoUnitarioSnapshotUsd: mat.costoUnitarioUsd,
      subtotalSnapshotUsd: roundUsd(qty * mat.costoUnitarioUsd),
      creadoEn: SEED_NOW,
    };
  };

  const comandaMateriales: StoredComandaMaterial[] = [
    makeMatSnap('80000000-0000-4000-8000-000000000001', COMANDA_IDS.cafeFachada, 0, 4.8),
    makeMatSnap('80000000-0000-4000-8000-000000000002', COMANDA_IDS.cafeFachada, 1, 1.5),
    makeMatSnap('80000000-0000-4000-8000-000000000003', COMANDA_IDS.cafeFachada, 4, 8.5),
    makeMatSnap('80000000-0000-4000-8000-000000000004', COMANDA_IDS.cafeFachada, 5, 4.8),
    makeMatSnap('80000000-0000-4000-8000-000000000005', COMANDA_IDS.cafeFachada, 7, 135),
    makeMatSnap('80000000-0000-4000-8000-000000000006', COMANDA_IDS.cafeFachada, 8, 2),
    makeMatSnap('80000000-0000-4000-8000-000000000007', COMANDA_IDS.cafeFachada, 9, 3),
    makeMatSnap('80000000-0000-4000-8000-000000000008', COMANDA_IDS.novaPack, 10, 6),
    makeMatSnap('80000000-0000-4000-8000-000000000009', COMANDA_IDS.novaPack, 11, 4.5),
    makeMatSnap('80000000-0000-4000-8000-000000000010', COMANDA_IDS.novaPack, 12, 8),
    makeMatSnap('80000000-0000-4000-8000-000000000011', COMANDA_IDS.novaPack, 13, 2),
  ];

  const cafeCost = roundUsd(
    comandaMateriales
      .filter((m) => m.comandaId === COMANDA_IDS.cafeFachada)
      .reduce((acc, m) => acc + m.subtotalSnapshotUsd, 0),
  );
  const novaCost = roundUsd(
    comandaMateriales
      .filter((m) => m.comandaId === COMANDA_IDS.novaPack)
      .reduce((acc, m) => acc + m.subtotalSnapshotUsd, 0),
  );

  const comandas: StoredComanda[] = [
    {
      id: COMANDA_IDS.cafeFachada,
      codigo: 'CMD-2026-0001',
      proyectoId: PROJECT_IDS.cafeCentral,
      clienteId: CLIENT_IDS.cafeCentral,
      titulo: 'Fachada ACM + Corpóreos 3D — CAFÉ CENTRAL',
      tipoTrabajo: 'fachada',
      estado: 'en_progreso',
      prioridad: 'alta',
      especificacion3dJson: JSON.stringify(CAFE_CENTRAL_SPEC_3D),
      resumenPublico: 'Fachada principal en Alucobond azul 4.0 x 1.2 m con letras corpóreas iluminadas en blanco cálido y marquesina frontal.',
      notasInternas: 'Validar altura real de acometida eléctrica antes del despacho.',
      costoDirectoUsd: cafeCost,
      margenPct: 45,
      precioVentaUsd: roundUsd(cafeCost * 1.45),
      progresoPct: 33,
      fechaEntregaEstimada: '2026-12-28T18:00:00.000Z',
      creadoPor: WORKER_IDS.admin,
      creadoEn: SEED_NOW,
      actualizadoEn: SEED_NOW,
    },
    {
      id: COMANDA_IDS.novaPack,
      codigo: 'CMD-2026-0002',
      proyectoId: PROJECT_IDS.boutiqueNova,
      clienteId: CLIENT_IDS.boutiqueNova,
      titulo: 'Pack Banners + Stickers + DTF — NOVA',
      tipoTrabajo: 'banner',
      estado: 'en_progreso',
      prioridad: 'normal',
      especificacion3dJson: null,
      resumenPublico: 'Paquete promocional de apertura: banners 13oz, stickers vinil troquelado, pendones roll-up y estampados DTF.',
      notasInternas: 'Empacar DTF separado en bolsa sellada para evitar humedad.',
      costoDirectoUsd: novaCost,
      margenPct: 45,
      precioVentaUsd: roundUsd(novaCost * 1.45),
      progresoPct: 40,
      fechaEntregaEstimada: '2026-12-27T18:00:00.000Z',
      creadoPor: WORKER_IDS.atencion,
      creadoEn: SEED_NOW,
      actualizadoEn: SEED_NOW,
    },
  ];

  const comandaItems: StoredComandaItem[] = [
    { id: '70000000-0000-4000-8000-000000000001', comandaId: COMANDA_IDS.cafeFachada, orden: 1, titulo: 'Diseño', descripcion: 'Vectorización 1:1 de logo y plano técnico de fachada ACM.', rolId: ROLE_IDS.disenador, trabajadorAsignadoId: WORKER_IDS.disenador, estado: 'completado', visibleCliente: true, actualizadoPor: WORKER_IDS.disenador, completadoEn: '2026-12-18T16:30:00.000Z', actualizadoEn: SEED_NOW },
    { id: '70000000-0000-4000-8000-000000000002', comandaId: COMANDA_IDS.cafeFachada, orden: 2, titulo: 'Fabricación', descripcion: 'Corte CNC de Alucobond, acrílico frontal y armado de bastidor metálico.', rolId: ROLE_IDS.fabricador, trabajadorAsignadoId: WORKER_IDS.fabricador, estado: 'completado', visibleCliente: true, actualizadoPor: WORKER_IDS.fabricador, completadoEn: '2026-12-19T19:00:00.000Z', actualizadoEn: SEED_NOW },
    { id: '70000000-0000-4000-8000-000000000003', comandaId: COMANDA_IDS.cafeFachada, orden: 3, titulo: 'Armado', descripcion: 'Doblado de faja 3D, fijación de módulos LED 12V y cableado de fuentes.', rolId: ROLE_IDS.armador, trabajadorAsignadoId: WORKER_IDS.armador, estado: 'en_progreso', visibleCliente: true, actualizadoPor: WORKER_IDS.armador, completadoEn: null, actualizadoEn: SEED_NOW },
    { id: '70000000-0000-4000-8000-000000000004', comandaId: COMANDA_IDS.cafeFachada, orden: 4, titulo: 'Ayudante auxiliar', descripcion: 'Limpieza de frentes acrílicos, sellado final y protección para traslado.', rolId: ROLE_IDS.ayudante_auxiliar, trabajadorAsignadoId: WORKER_IDS.auxiliar, estado: 'pendiente', visibleCliente: true, actualizadoPor: null, completadoEn: null, actualizadoEn: SEED_NOW },
    { id: '70000000-0000-4000-8000-000000000005', comandaId: COMANDA_IDS.cafeFachada, orden: 5, titulo: 'Instalación', descripcion: 'Montaje en sitio, nivelación, conexión de reflectores y prueba nocturna.', rolId: ROLE_IDS.instalador, trabajadorAsignadoId: WORKER_IDS.instalador, estado: 'pendiente', visibleCliente: true, actualizadoPor: null, completadoEn: null, actualizadoEn: SEED_NOW },
    { id: '70000000-0000-4000-8000-000000000006', comandaId: COMANDA_IDS.cafeFachada, orden: 6, titulo: 'Atención al cliente', descripcion: 'Confirmación de entrega, firma de conformidad y envío de fotos finales.', rolId: ROLE_IDS.atencion_cliente, trabajadorAsignadoId: WORKER_IDS.atencion, estado: 'pendiente', visibleCliente: true, actualizadoPor: null, completadoEn: null, actualizadoEn: SEED_NOW },

    { id: '70000000-0000-4000-8000-000000000007', comandaId: COMANDA_IDS.novaPack, orden: 1, titulo: 'Diseño', descripcion: 'Adecuación de artes finales para banner, stickers y planchas DTF.', rolId: ROLE_IDS.disenador, trabajadorAsignadoId: WORKER_IDS.disenador, estado: 'completado', visibleCliente: true, actualizadoPor: WORKER_IDS.disenador, completadoEn: '2026-12-18T14:00:00.000Z', actualizadoEn: SEED_NOW },
    { id: '70000000-0000-4000-8000-000000000008', comandaId: COMANDA_IDS.novaPack, orden: 2, titulo: 'Plotter', descripcion: 'Impresión de lona banner 13oz y corte de vinil adhesivo sticker.', rolId: ROLE_IDS.plotter, trabajadorAsignadoId: WORKER_IDS.plotter, estado: 'completado', visibleCliente: true, actualizadoPor: WORKER_IDS.plotter, completadoEn: '2026-12-19T17:15:00.000Z', actualizadoEn: SEED_NOW },
    { id: '70000000-0000-4000-8000-000000000009', comandaId: COMANDA_IDS.novaPack, orden: 3, titulo: 'DTF', descripcion: 'Impresión y curado de 8 metros de DTF textil para franelas de staff.', rolId: ROLE_IDS.dtf, trabajadorAsignadoId: WORKER_IDS.dtf, estado: 'en_progreso', visibleCliente: true, actualizadoPor: WORKER_IDS.dtf, completadoEn: null, actualizadoEn: SEED_NOW },
    { id: '70000000-0000-4000-8000-000000000010', comandaId: COMANDA_IDS.novaPack, orden: 4, titulo: 'Ayudante auxiliar', descripcion: 'Armado de 2 estructuras pendón roll-up, empaque y etiquetado.', rolId: ROLE_IDS.ayudante_auxiliar, trabajadorAsignadoId: WORKER_IDS.auxiliar2, estado: 'pendiente', visibleCliente: true, actualizadoPor: null, completadoEn: null, actualizadoEn: SEED_NOW },
    { id: '70000000-0000-4000-8000-000000000011', comandaId: COMANDA_IDS.novaPack, orden: 5, titulo: 'Atención al cliente', descripcion: 'Notificación de pedido listo y coordinación de retiro en tienda.', rolId: ROLE_IDS.atencion_cliente, trabajadorAsignadoId: WORKER_IDS.atencion, estado: 'pendiente', visibleCliente: true, actualizadoPor: null, completadoEn: null, actualizadoEn: SEED_NOW },
  ];

  const adjuntos: StoredAdjunto[] = [
    { id: '90000000-0000-4000-8000-000000000001', proyectoId: PROJECT_IDS.cafeCentral, comandaId: COMANDA_IDS.cafeFachada, nombre: 'Render Fachada Café Central (Aprobado)', url: 'https://drive.google.com/file/d/1CafeCentralRenderAprobado/view', proveedor: 'google_drive', tipo: 'referencia', visibleCliente: true, subidoPor: WORKER_IDS.disenador, creadoEn: SEED_NOW },
    { id: '90000000-0000-4000-8000-000000000002', proyectoId: PROJECT_IDS.cafeCentral, comandaId: COMANDA_IDS.cafeFachada, nombre: 'Plano CNC y Despiece ACM Interno', url: 'https://drive.google.com/file/d/1CafeCentralPlanoCNC/view', proveedor: 'google_drive', tipo: 'plano', visibleCliente: false, subidoPor: WORKER_IDS.disenador, creadoEn: SEED_NOW },
    { id: '90000000-0000-4000-8000-000000000003', proyectoId: PROJECT_IDS.cafeCentral, comandaId: null, nombre: 'Foto Levantamiento Sitio Original', url: 'https://drive.google.com/file/d/1CafeCentralFotoSitio/view', proveedor: 'google_drive', tipo: 'foto_sitio', visibleCliente: false, subidoPor: WORKER_IDS.atencion, creadoEn: SEED_NOW },
    { id: '90000000-0000-4000-8000-000000000004', proyectoId: PROJECT_IDS.boutiqueNova, comandaId: COMANDA_IDS.novaPack, nombre: 'Arte Final Pack Inauguración Nova', url: 'https://drive.google.com/file/d/1BoutiqueNovaArteFinal/view', proveedor: 'google_drive', tipo: 'arte', visibleCliente: true, subidoPor: WORKER_IDS.disenador, creadoEn: SEED_NOW },
    { id: '90000000-0000-4000-8000-000000000005', proyectoId: PROJECT_IDS.boutiqueNova, comandaId: COMANDA_IDS.novaPack, nombre: 'Planchas DTF 8m (Archivo de Producción)', url: 'https://drive.google.com/file/d/1BoutiqueNovaDTFPlanchas/view', proveedor: 'google_drive', tipo: 'arte', visibleCliente: false, subidoPor: WORKER_IDS.dtf, creadoEn: SEED_NOW },
  ];

  const auditoria: StoredAuditoria[] = [
    { id: 'a0000000-0000-4000-8000-000000000001', comandaId: COMANDA_IDS.cafeFachada, itemId: null, actorTrabajadorId: WORKER_IDS.admin, actorRolCodigo: 'administrador', accion: 'comanda_creada', estadoAnterior: null, estadoNuevo: 'pendiente', detalle: 'Comanda creada a partir de cotización 3D de Fachada Café Central.', creadoEn: '2026-12-18T10:00:00.000Z' },
    { id: 'a0000000-0000-4000-8000-000000000002', comandaId: COMANDA_IDS.cafeFachada, itemId: '70000000-0000-4000-8000-000000000001', actorTrabajadorId: WORKER_IDS.disenador, actorRolCodigo: 'disenador', accion: 'item_estado_actualizado', estadoAnterior: 'pendiente', estadoNuevo: 'completado', detalle: 'Diseño y plano CNC listos para corte.', creadoEn: '2026-12-18T16:30:00.000Z' },
    { id: 'a0000000-0000-4000-8000-000000000003', comandaId: COMANDA_IDS.cafeFachada, itemId: '70000000-0000-4000-8000-000000000002', actorTrabajadorId: WORKER_IDS.fabricador, actorRolCodigo: 'fabricador', accion: 'item_estado_actualizado', estadoAnterior: 'en_progreso', estadoNuevo: 'completado', detalle: 'Corte CNC y bastidor metálico finalizados.', creadoEn: '2026-12-19T19:00:00.000Z' },
    { id: 'a0000000-0000-4000-8000-000000000004', comandaId: COMANDA_IDS.cafeFachada, itemId: '70000000-0000-4000-8000-000000000003', actorTrabajadorId: WORKER_IDS.armador, actorRolCodigo: 'armador', accion: 'item_estado_actualizado', estadoAnterior: 'pendiente', estadoNuevo: 'en_progreso', detalle: 'Iniciado montaje de faja 3D y módulos LED 12V.', creadoEn: '2026-12-20T09:00:00.000Z' },
    { id: 'a0000000-0000-4000-8000-000000000005', comandaId: COMANDA_IDS.novaPack, itemId: null, actorTrabajadorId: WORKER_IDS.atencion, actorRolCodigo: 'atencion_cliente', accion: 'comanda_creada', estadoAnterior: null, estadoNuevo: 'pendiente', detalle: 'Comanda generada para campaña de inauguración Boutique Nova.', creadoEn: '2026-12-18T11:00:00.000Z' },
    { id: 'a0000000-0000-4000-8000-000000000006', comandaId: COMANDA_IDS.novaPack, itemId: '70000000-0000-4000-8000-000000000008', actorTrabajadorId: WORKER_IDS.plotter, actorRolCodigo: 'plotter', accion: 'item_estado_actualizado', estadoAnterior: 'en_progreso', estadoNuevo: 'completado', detalle: 'Lona banner 13oz y stickers vinil entregados a mesa de empaque.', creadoEn: '2026-12-19T17:15:00.000Z' },
    { id: 'a0000000-0000-4000-8000-000000000007', comandaId: COMANDA_IDS.novaPack, itemId: '70000000-0000-4000-8000-000000000009', actorTrabajadorId: WORKER_IDS.dtf, actorRolCodigo: 'dtf', accion: 'item_estado_actualizado', estadoAnterior: 'pendiente', estadoNuevo: 'en_progreso', detalle: 'Imprimiendo lote de 8 metros de DTF textil.', creadoEn: '2026-12-20T10:30:00.000Z' },
  ];

  return {
    roles,
    trabajadores,
    sesiones: [],
    clientes,
    proyectos,
    materiales,
    comandas,
    comandaItems,
    comandaMateriales,
    adjuntos,
    auditoria,
  };
}

class DemoStateStore {
  private memoryState: DemoDatabaseState | null = null;
  private memoryToken: string | null = null;

  constructor(
    private readonly dbKey: string = DEMO_STORAGE_KEY,
    private readonly tokenKey: string = DEMO_TOKEN_KEY,
  ) {}

  read(): DemoDatabaseState {
    try {
      const raw = localStorage.getItem(this.dbKey);
      if (raw) {
        return JSON.parse(raw) as DemoDatabaseState;
      }
    } catch {
      if (this.memoryState) return this.memoryState;
    }

    const seeded = createDemoSeedState();
    this.write(seeded);
    return seeded;
  }

  write(state: DemoDatabaseState): void {
    this.memoryState = state;
    try {
      localStorage.setItem(this.dbKey, JSON.stringify(state));
    } catch {
      // Ignore storage quota / SSR errors
    }
  }

  getToken(): string | null {
    try {
      return localStorage.getItem(this.tokenKey);
    } catch {
      return this.memoryToken;
    }
  }

  setToken(token: string | null): void {
    this.memoryToken = token;
    try {
      if (token) localStorage.setItem(this.tokenKey, token);
      else localStorage.removeItem(this.tokenKey);
    } catch {
      // Ignore storage errors
    }
  }

  reset(): void {
    this.write(createDemoSeedState());
    this.setToken(null);
  }
}

function buildAuthUser(state: DemoDatabaseState, worker: StoredWorker): AuthUser {
  const role = state.roles.find((r) => r.id === worker.rolId);
  if (!role) throw new ApiError(401, 'Rol de usuario inválido.', 'UNAUTHORIZED');
  return {
    id: worker.id,
    nombre: worker.nombre,
    usuario: worker.usuario,
    email: worker.email,
    rolId: role.id,
    rolCodigo: role.codigo,
    rolNombre: role.nombre,
    esAdmin: role.esAdmin,
    puedeCrearComandas: role.puedeCrearComandas,
    puedeVerCostos: role.puedeVerCostos,
    activo: worker.activo,
  };
}

function stripWorker(w: StoredWorker): WorkerSummary {
  return {
    id: w.id,
    nombre: w.nombre,
    usuario: w.usuario,
    email: w.email,
    rolId: w.rolId,
    rolCodigo: w.rolCodigo,
    rolNombre: w.rolNombre,
    activo: w.activo,
    creadoEn: w.creadoEn,
    actualizadoEn: w.actualizadoEn,
  };
}

function computeProgress(items: ReadonlyArray<{ estado: ItemStatus }>): {
  progresoPct: number;
  computedStatus: ComandaStatus;
} {
  if (items.length === 0) return { progresoPct: 0, computedStatus: 'pendiente' };
  const done = items.filter((i) => i.estado === 'completado').length;
  const active = items.filter((i) => i.estado === 'en_progreso').length;
  const progresoPct = Math.round((done / items.length) * 100);
  if (done === items.length) return { progresoPct, computedStatus: 'lista' };
  if (done > 0 || active > 0) return { progresoPct, computedStatus: 'en_progreso' };
  return { progresoPct, computedStatus: 'pendiente' };
}

function nextCorrelative(codes: string[], prefix: string): string {
  let max = 0;
  for (const code of codes) {
    if (code.startsWith(prefix)) {
      const n = Number.parseInt(code.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

export interface DemoOperationsAdaptersBundle {
  tokenStore: TokenStorePort;
  auth: AuthPort;
  publicTracking: PublicTrackingPort;
  operations: OperationsPort;
  catalog: CatalogPort;
  metrics: MetricsPort;
  resetDemoData: () => void;
}

export function createDemoOperationsAdapters(): DemoOperationsAdaptersBundle {
  const store = new DemoStateStore();

  const tokenStore: TokenStorePort = {
    getToken: () => store.getToken(),
    setToken: (token) => store.setToken(token),
  };

  const requireUser = (state: DemoDatabaseState): AuthUser => {
    const token = store.getToken();
    if (!token) throw new ApiError(401, 'Sesión requerida.', 'UNAUTHORIZED');
    const now = new Date().toISOString();
    const session = state.sesiones.find(
      (s) => s.token === token && s.revokedAt === null && s.expiresAt > now,
    );
    if (!session) throw new ApiError(401, 'Sesión expirada o revocada.', 'UNAUTHORIZED');
    const worker = state.trabajadores.find((w) => w.id === session.trabajadorId && w.activo);
    if (!worker) throw new ApiError(401, 'Usuario inactivo o inválido.', 'UNAUTHORIZED');
    return buildAuthUser(state, worker);
  };

  const requireAdmin = (state: DemoDatabaseState): AuthUser => {
    const user = requireUser(state);
    if (!user.esAdmin) {
      throw new ApiError(403, 'Esta acción requiere permisos de administrador.', 'FORBIDDEN');
    }
    return user;
  };

  const requireRoles = (state: DemoDatabaseState, codigos: RoleCode[]): AuthUser => {
    const user = requireUser(state);
    if (!codigos.includes(user.rolCodigo)) {
      throw new ApiError(403, `Acceso restringido a los roles: ${codigos.join(', ')}.`, 'FORBIDDEN');
    }
    return user;
  };

  const resolveRole = (state: DemoDatabaseState, rolId?: string, rolCodigo?: RoleCode): RoleInfo => {
    const found = rolId
      ? state.roles.find((r) => r.id === rolId)
      : rolCodigo
        ? state.roles.find((r) => r.codigo === rolCodigo)
        : undefined;
    if (!found) throw new ApiError(400, 'El rol especificado no existe.', 'BAD_REQUEST');
    return found;
  };

  const mapComandaSummary = (
    state: DemoDatabaseState,
    c: StoredComanda,
    canSeeCosts: boolean,
  ): ComandaSummary => {
    const proyecto = state.proyectos.find((p) => p.id === c.proyectoId);
    const cliente = state.clientes.find((cl) => cl.id === c.clienteId);
    const items = state.comandaItems.filter((i) => i.comandaId === c.id);
    const summary: ComandaSummary = {
      id: c.id,
      codigo: c.codigo,
      proyectoId: c.proyectoId,
      proyectoCodigo: proyecto?.codigo ?? '',
      proyectoNombre: proyecto?.nombre ?? '',
      clienteId: c.clienteId,
      clienteNombre: cliente?.nombre ?? '',
      titulo: c.titulo,
      tipoTrabajo: c.tipoTrabajo,
      estado: c.estado,
      prioridad: c.prioridad,
      resumenPublico: c.resumenPublico,
      progresoPct: c.progresoPct,
      itemsTotal: items.length,
      itemsCompletados: items.filter((i) => i.estado === 'completado').length,
      itemsEnProgreso: items.filter((i) => i.estado === 'en_progreso').length,
      fechaEntregaEstimada: c.fechaEntregaEstimada,
      creadoPor: c.creadoPor,
      creadoEn: c.creadoEn,
      actualizadoEn: c.actualizadoEn,
    };
    if (canSeeCosts) {
      summary.notasInternas = c.notasInternas;
      summary.costoDirectoUsd = c.costoDirectoUsd;
      summary.margenPct = c.margenPct;
      summary.precioVentaUsd = c.precioVentaUsd;
    }
    return summary;
  };

  const mapComandaDetail = (
    state: DemoDatabaseState,
    c: StoredComanda,
    user: AuthUser,
  ): ComandaDetail => {
    const canSeeAll = user.esAdmin || user.puedeCrearComandas;
    const rawItems = state.comandaItems
      .filter((i) => i.comandaId === c.id)
      .sort((a, b) => a.orden - b.orden);

    if (!canSeeAll) {
      const assigned = rawItems.some(
        (i) => i.rolId === user.rolId || i.trabajadorAsignadoId === user.id,
      );
      if (!assigned) {
        throw new ApiError(403, 'No tienes etapas asignadas en esta comanda.', 'FORBIDDEN');
      }
    }

    const items: ComandaItemRecord[] = rawItems.map((i) => {
      const role = state.roles.find((r) => r.id === i.rolId);
      const assignedWorker = state.trabajadores.find((w) => w.id === i.trabajadorAsignadoId);
      const updater = state.trabajadores.find((w) => w.id === i.actualizadoPor);
      return {
        id: i.id,
        comandaId: i.comandaId,
        orden: i.orden,
        titulo: i.titulo,
        descripcion: i.descripcion,
        rolId: i.rolId,
        rolCodigo: role?.codigo ?? 'ayudante_auxiliar',
        rolNombre: role?.nombre ?? '',
        trabajadorAsignadoId: i.trabajadorAsignadoId,
        trabajadorAsignadoNombre: assignedWorker?.nombre ?? null,
        estado: i.estado,
        visibleCliente: i.visibleCliente,
        actualizadoPor: i.actualizadoPor,
        actualizadoPorNombre: updater?.nombre ?? null,
        completadoEn: i.completadoEn,
        actualizadoEn: i.actualizadoEn,
      };
    });

    const materiales: ComandaMaterialRecord[] = state.comandaMateriales
      .filter((m) => m.comandaId === c.id)
      .map((m) => {
        const rec: ComandaMaterialRecord = {
          id: m.id,
          comandaId: m.comandaId,
          materialId: m.materialId,
          materialNombreSnapshot: m.materialNombreSnapshot,
          unidadSnapshot: m.unidadSnapshot,
          cantidad: m.cantidad,
          creadoEn: m.creadoEn,
        };
        if (user.puedeVerCostos) {
          rec.costoUnitarioSnapshotUsd = m.costoUnitarioSnapshotUsd;
          rec.subtotalSnapshotUsd = m.subtotalSnapshotUsd;
        }
        return rec;
      });

    const adjuntos: AdjuntoRecord[] = state.adjuntos
      .filter(
        (a) =>
          (a.comandaId === c.id || (a.proyectoId === c.proyectoId && a.comandaId === null)) &&
          (canSeeAll || a.comandaId === c.id || a.visibleCliente),
      )
      .map((a) => {
        const uploader = state.trabajadores.find((w) => w.id === a.subidoPor);
        return {
          ...a,
          subidoPorNombre: uploader?.nombre ?? null,
        };
      });

    return {
      ...mapComandaSummary(state, c, user.puedeVerCostos),
      especificacion3dJson: c.especificacion3dJson,
      items,
      materiales,
      adjuntos,
    };
  };

  const auth: AuthPort = {
    async login(usuario: string, password: string): Promise<LoginResult> {
      const state = store.read();
      const worker = state.trabajadores.find(
        (w) => w.usuario.toLowerCase() === usuario.trim().toLowerCase(),
      );
      if (!worker || !worker.activo || worker.passwordHash !== demoHash(password)) {
        throw new ApiError(401, 'Credenciales inválidas o usuario inactivo.', 'UNAUTHORIZED');
      }

      const token = `demo_${makeUuid().replace(/-/g, '')}`;
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      state.sesiones.push({ token, trabajadorId: worker.id, expiresAt, revokedAt: null });
      store.write(state);

      return { token, expiresAt, user: buildAuthUser(state, worker) };
    },

    async logout(): Promise<void> {
      const token = store.getToken();
      if (!token) return;
      const state = store.read();
      const session = state.sesiones.find((s) => s.token === token && s.revokedAt === null);
      if (session) {
        session.revokedAt = new Date().toISOString();
        store.write(state);
      }
    },

    async me(): Promise<AuthUser> {
      const state = store.read();
      return requireUser(state);
    },
  };

  const publicTracking: PublicTrackingPort = {
    async lookupByCodigo(codigo: string): Promise<PublicComandaView> {
      const state = store.read();
      const normalized = codigo.trim().toUpperCase();
      const comanda = state.comandas.find((c) => c.codigo.trim().toUpperCase() === normalized);
      if (!comanda) {
        throw new ApiError(404, 'No se encontró una comanda con ese código.', 'NOT_FOUND');
      }
      const proyecto = state.proyectos.find((p) => p.id === comanda.proyectoId);
      const cliente = state.clientes.find((cl) => cl.id === comanda.clienteId);

      const items = state.comandaItems
        .filter((i) => i.comandaId === comanda.id && i.visibleCliente)
        .sort((a, b) => a.orden - b.orden)
        .map((i) => ({
          id: i.id,
          orden: i.orden,
          titulo: i.titulo,
          descripcion: i.descripcion,
          rolNombre: state.roles.find((r) => r.id === i.rolId)?.nombre ?? '',
          estado: i.estado,
          completadoEn: i.completadoEn,
        }));

      const adjuntos = state.adjuntos
        .filter((a) => a.comandaId === comanda.id && a.visibleCliente)
        .map((a) => ({
          id: a.id,
          nombre: a.nombre,
          url: a.url,
          proveedor: a.proveedor,
          tipo: a.tipo,
          creadoEn: a.creadoEn,
        }));

      return {
        codigo: comanda.codigo,
        titulo: comanda.titulo,
        proyectoNombre: proyecto?.nombre ?? '',
        clienteNombre: cliente?.nombre ?? '',
        tipoTrabajo: comanda.tipoTrabajo,
        estado: comanda.estado,
        prioridad: comanda.prioridad,
        resumenPublico: comanda.resumenPublico,
        especificacion3dJson: comanda.especificacion3dJson,
        progresoPct: comanda.progresoPct,
        fechaEntregaEstimada: comanda.fechaEntregaEstimada,
        actualizadoEn: comanda.actualizadoEn,
        items,
        adjuntos,
      };
    },
  };

  const operations: OperationsPort = {
    async listComandas(): Promise<ComandaSummary[]> {
      const state = store.read();
      const user = requireUser(state);
      const canSeeAll = user.esAdmin || user.puedeCrearComandas;
      const filtered = canSeeAll
        ? state.comandas
        : state.comandas.filter((c) =>
            state.comandaItems.some(
              (i) =>
                i.comandaId === c.id &&
                (i.rolId === user.rolId || i.trabajadorAsignadoId === user.id),
            ),
          );
      return filtered
        .slice()
        .sort((a, b) => b.actualizadoEn.localeCompare(a.actualizadoEn))
        .map((c) => mapComandaSummary(state, c, user.puedeVerCostos));
    },

    async getComandaDetail(id: string): Promise<ComandaDetail> {
      const state = store.read();
      const user = requireUser(state);
      const comanda = state.comandas.find((c) => c.id === id);
      if (!comanda) throw new ApiError(404, 'Comanda no encontrada.', 'NOT_FOUND');
      return mapComandaDetail(state, comanda, user);
    },

    async createComanda(input: CreateComandaInput): Promise<ComandaDetail> {
      const state = store.read();
      const actor = requireRoles(state, ['administrador', 'atencion_cliente']);
      const proyecto = state.proyectos.find((p) => p.id === input.proyectoId);
      if (!proyecto) throw new ApiError(400, 'El proyecto especificado no existe.', 'BAD_REQUEST');
      const clienteId = input.clienteId ?? proyecto.clienteId;
      if (!state.clientes.some((c) => c.id === clienteId)) {
        throw new ApiError(400, 'El cliente especificado no existe.', 'BAD_REQUEST');
      }

      const now = new Date().toISOString();
      const year = new Date().getUTCFullYear();
      const codigo = nextCorrelative(
        state.comandas.map((c) => c.codigo),
        `CMD-${year}-`,
      );
      const comandaId = makeUuid();

      const newMats: StoredComandaMaterial[] = (input.materiales ?? []).map((mInput) => {
        if (!Number.isFinite(mInput.cantidad) || mInput.cantidad <= 0) {
          throw new ApiError(400, 'La cantidad de cada material debe ser mayor que 0.', 'BAD_REQUEST');
        }
        const mat = state.materiales.find((m) => m.id === mInput.materialId);
        if (!mat) throw new ApiError(400, 'El material especificado no existe.', 'BAD_REQUEST');
        return {
          id: makeUuid(),
          comandaId,
          materialId: mat.id,
          materialNombreSnapshot: mat.nombre,
          unidadSnapshot: mat.unidad,
          cantidad: mInput.cantidad,
          costoUnitarioSnapshotUsd: mat.costoUnitarioUsd,
          subtotalSnapshotUsd: roundUsd(mInput.cantidad * mat.costoUnitarioUsd),
          creadoEn: now,
        };
      });

      const matTotal = roundUsd(newMats.reduce((acc, m) => acc + m.subtotalSnapshotUsd, 0));
      let costoDirectoUsd = matTotal;
      let margenPct = newMats.length > 0 ? 45 : 0;
      let precioVentaUsd = roundUsd(costoDirectoUsd * (1 + margenPct / 100));

      if (actor.esAdmin) {
        if (input.costoDirectoUsd !== undefined) costoDirectoUsd = roundUsd(Math.max(0, input.costoDirectoUsd));
        if (input.margenPct !== undefined) margenPct = roundUsd(Math.max(0, input.margenPct));
        precioVentaUsd =
          input.precioVentaUsd !== undefined
            ? roundUsd(Math.max(0, input.precioVentaUsd))
            : roundUsd(costoDirectoUsd * (1 + margenPct / 100));
      }

      const newItems: StoredComandaItem[] = (input.items ?? []).map((item, idx) => {
        const role = resolveRole(state, item.rolId, item.rolCodigo);
        return {
          id: makeUuid(),
          comandaId,
          orden: idx + 1,
          titulo: item.titulo.trim(),
          descripcion: item.descripcion ?? null,
          rolId: role.id,
          trabajadorAsignadoId: item.trabajadorAsignadoId ?? null,
          estado: 'pendiente',
          visibleCliente: item.visibleCliente !== false,
          actualizadoPor: null,
          completadoEn: null,
          actualizadoEn: now,
        };
      });

      const newAdjuntos: StoredAdjunto[] = (input.adjuntos ?? []).map((adj) => ({
        id: makeUuid(),
        proyectoId: adj.proyectoId ?? input.proyectoId,
        comandaId,
        nombre: adj.nombre.trim(),
        url: validateHttpUrl(adj.url),
        proveedor: adj.proveedor ?? 'google_drive',
        tipo: adj.tipo ?? 'arte',
        visibleCliente: Boolean(adj.visibleCliente),
        subidoPor: actor.id,
        creadoEn: now,
      }));

      const { progresoPct, computedStatus } = computeProgress(newItems);
      const comanda: StoredComanda = {
        id: comandaId,
        codigo,
        proyectoId: input.proyectoId,
        clienteId,
        titulo: input.titulo.trim(),
        tipoTrabajo: input.tipoTrabajo,
        estado: computedStatus,
        prioridad: input.prioridad ?? 'normal',
        especificacion3dJson: input.especificacion3dJson ?? null,
        resumenPublico: input.resumenPublico ?? null,
        notasInternas: input.notasInternas ?? null,
        costoDirectoUsd,
        margenPct,
        precioVentaUsd,
        progresoPct,
        fechaEntregaEstimada: input.fechaEntregaEstimada ?? null,
        creadoPor: actor.id,
        creadoEn: now,
        actualizadoEn: now,
      };

      state.comandas.push(comanda);
      state.comandaMateriales.push(...newMats);
      state.comandaItems.push(...newItems);
      state.adjuntos.push(...newAdjuntos);
      state.auditoria.push({
        id: makeUuid(),
        comandaId,
        itemId: null,
        actorTrabajadorId: actor.id,
        actorRolCodigo: actor.rolCodigo,
        accion: 'comanda_creada',
        estadoAnterior: null,
        estadoNuevo: computedStatus,
        detalle: `Comanda ${codigo} creada con ${newItems.length} etapa(s) y ${newMats.length} material(es).`,
        creadoEn: now,
      });

      store.write(state);
      return mapComandaDetail(state, comanda, actor);
    },

    async updateItemEstado(
      comandaId: string,
      itemId: string,
      estado: ItemStatus,
      nota?: string,
    ): Promise<ComandaDetail> {
      const state = store.read();
      const actor = requireUser(state);
      const comanda = state.comandas.find((c) => c.id === comandaId);
      if (!comanda) throw new ApiError(404, 'Comanda no encontrada.', 'NOT_FOUND');

      const item = state.comandaItems.find((i) => i.id === itemId && i.comandaId === comandaId);
      if (!item) throw new ApiError(404, 'Etapa de comanda no encontrada.', 'NOT_FOUND');

      const allowed =
        actor.esAdmin || item.rolId === actor.rolId || item.trabajadorAsignadoId === actor.id;
      if (!allowed) {
        throw new ApiError(403, 'No puedes actualizar una etapa asignada a otro rol o trabajador.', 'FORBIDDEN');
      }

      const prevEstado = item.estado;
      const now = new Date().toISOString();
      item.estado = estado;
      item.actualizadoPor = actor.id;
      item.completadoEn = estado === 'completado' ? now : null;
      item.actualizadoEn = now;

      const items = state.comandaItems.filter((i) => i.comandaId === comandaId);
      const { progresoPct, computedStatus } = computeProgress(items);
      comanda.progresoPct = progresoPct;
      if (comanda.estado !== 'entregada' && comanda.estado !== 'cancelada') {
        comanda.estado = computedStatus;
      }
      comanda.actualizadoEn = now;

      const baseDetail = `Etapa "${item.titulo}" actualizada a ${estado} (${progresoPct}%).`;
      state.auditoria.push({
        id: makeUuid(),
        comandaId,
        itemId,
        actorTrabajadorId: actor.id,
        actorRolCodigo: actor.rolCodigo,
        accion: 'item_estado_actualizado',
        estadoAnterior: prevEstado,
        estadoNuevo: estado,
        detalle: nota?.trim() ? `${baseDetail} ${nota.trim()}` : baseDetail,
        creadoEn: now,
      });

      store.write(state);
      return mapComandaDetail(state, comanda, actor);
    },

    async addAdjunto(comandaId: string, input: CreateAdjuntoInput): Promise<AdjuntoRecord> {
      const state = store.read();
      const actor = requireUser(state);
      const comanda = state.comandas.find((c) => c.id === comandaId);
      if (!comanda) throw new ApiError(404, 'Comanda no encontrada.', 'NOT_FOUND');

      const canSeeAll = actor.esAdmin || actor.puedeCrearComandas;
      if (!canSeeAll) {
        const assigned = state.comandaItems.some(
          (i) =>
            i.comandaId === comandaId &&
            (i.rolId === actor.rolId || i.trabajadorAsignadoId === actor.id),
        );
        if (!assigned) throw new ApiError(403, 'No tienes etapas asignadas en esta comanda.', 'FORBIDDEN');
      }

      const now = new Date().toISOString();
      const adj: StoredAdjunto = {
        id: makeUuid(),
        proyectoId: input.proyectoId ?? comanda.proyectoId,
        comandaId,
        nombre: input.nombre.trim(),
        url: validateHttpUrl(input.url),
        proveedor: input.proveedor ?? 'google_drive',
        tipo: input.tipo ?? 'arte',
        visibleCliente: Boolean(input.visibleCliente),
        subidoPor: actor.id,
        creadoEn: now,
      };
      state.adjuntos.push(adj);
      state.auditoria.push({
        id: makeUuid(),
        comandaId,
        itemId: null,
        actorTrabajadorId: actor.id,
        actorRolCodigo: actor.rolCodigo,
        accion: 'adjunto_agregado',
        estadoAnterior: null,
        estadoNuevo: null,
        detalle: `Adjunto agregado: "${adj.nombre}" (${adj.tipo}).`,
        creadoEn: now,
      });
      store.write(state);

      return { ...adj, subidoPorNombre: actor.nombre };
    },

    async listAuditoria(comandaId: string): Promise<AuditoriaRecord[]> {
      const state = store.read();
      requireAdmin(state);
      if (!state.comandas.some((c) => c.id === comandaId)) {
        throw new ApiError(404, 'Comanda no encontrada.', 'NOT_FOUND');
      }
      return state.auditoria
        .filter((a) => a.comandaId === comandaId)
        .slice()
        .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn))
        .map((a) => ({
          ...a,
          actorNombre: state.trabajadores.find((w) => w.id === a.actorTrabajadorId)?.nombre ?? null,
        }));
    },
  };

  const catalog: CatalogPort = {
    async listRoles(): Promise<RoleInfo[]> {
      const state = store.read();
      requireUser(state);
      return state.roles.slice().sort((a, b) => a.ordenFlujo - b.ordenFlujo);
    },

    async listTrabajadores(): Promise<WorkerSummary[]> {
      const state = store.read();
      requireAdmin(state);
      return state.trabajadores.map(stripWorker);
    },

    async createTrabajador(input: CreateTrabajadorInput): Promise<WorkerSummary> {
      const state = store.read();
      requireAdmin(state);
      if (input.password.length < 6) {
        throw new ApiError(400, 'La contraseña debe tener al menos 6 caracteres.', 'BAD_REQUEST');
      }
      const userNorm = input.usuario.trim().toLowerCase();
      const emailNorm = input.email.trim().toLowerCase();
      if (
        state.trabajadores.some(
          (w) => w.usuario.toLowerCase() === userNorm || w.email.toLowerCase() === emailNorm,
        )
      ) {
        throw new ApiError(409, 'Ya existe un trabajador con ese usuario o email.', 'CONFLICT');
      }
      const role = resolveRole(state, input.rolId, input.rolCodigo);
      const now = new Date().toISOString();
      const worker: StoredWorker = {
        id: makeUuid(),
        nombre: input.nombre.trim(),
        usuario: userNorm,
        email: emailNorm,
        passwordHash: demoHash(input.password),
        rolId: role.id,
        rolCodigo: role.codigo,
        rolNombre: role.nombre,
        activo: input.activo !== false,
        creadoEn: now,
        actualizadoEn: now,
      };
      state.trabajadores.push(worker);
      store.write(state);
      return stripWorker(worker);
    },

    async updateTrabajador(id: string, input: UpdateTrabajadorInput): Promise<WorkerSummary> {
      const state = store.read();
      requireAdmin(state);
      const worker = state.trabajadores.find((w) => w.id === id);
      if (!worker) throw new ApiError(404, 'Trabajador no encontrado.', 'NOT_FOUND');

      if (input.nombre !== undefined) worker.nombre = input.nombre.trim();
      if (input.email !== undefined) {
        const emailNorm = input.email.trim().toLowerCase();
        if (state.trabajadores.some((w) => w.id !== id && w.email.toLowerCase() === emailNorm)) {
          throw new ApiError(409, 'El email ya está registrado por otro trabajador.', 'CONFLICT');
        }
        worker.email = emailNorm;
      }
      if (input.password !== undefined) {
        if (input.password.length < 6) {
          throw new ApiError(400, 'La contraseña debe tener al menos 6 caracteres.', 'BAD_REQUEST');
        }
        worker.passwordHash = demoHash(input.password);
      }
      if (input.rolId !== undefined || input.rolCodigo !== undefined) {
        const role = resolveRole(state, input.rolId, input.rolCodigo);
        worker.rolId = role.id;
        worker.rolCodigo = role.codigo;
        worker.rolNombre = role.nombre;
      }
      if (input.activo !== undefined) worker.activo = input.activo;
      worker.actualizadoEn = new Date().toISOString();
      store.write(state);
      return stripWorker(worker);
    },

    async listClientes(): Promise<ClienteRecord[]> {
      const state = store.read();
      const user = requireUser(state);
      const includeSensitive = user.esAdmin || user.puedeCrearComandas;
      return state.clientes
        .slice()
        .sort((a, b) => a.nombre.localeCompare(b.nombre))
        .map((c) => {
          const rec: ClienteRecord = {
            id: c.id,
            nombre: c.nombre,
            empresa: c.empresa,
            creadoEn: c.creadoEn,
          };
          if (includeSensitive) {
            rec.telefono = c.telefono;
            rec.email = c.email;
            rec.notasInternas = c.notasInternas;
          }
          return rec;
        });
    },

    async createCliente(input: CreateClienteInput): Promise<ClienteRecord> {
      const state = store.read();
      requireRoles(state, ['administrador', 'atencion_cliente']);
      const cliente: StoredCliente = {
        id: makeUuid(),
        nombre: input.nombre.trim(),
        empresa: input.empresa ?? null,
        telefono: input.telefono ?? null,
        email: input.email ?? null,
        notasInternas: input.notasInternas ?? null,
        creadoEn: new Date().toISOString(),
      };
      state.clientes.push(cliente);
      store.write(state);
      return { ...cliente };
    },

    async listProyectos(): Promise<ProyectoRecord[]> {
      const state = store.read();
      requireUser(state);
      return state.proyectos.map((p) => ({
        ...p,
        clienteNombre: state.clientes.find((c) => c.id === p.clienteId)?.nombre ?? '',
      }));
    },

    async createProyecto(input: CreateProyectoInput): Promise<ProyectoRecord> {
      const state = store.read();
      const actor = requireRoles(state, ['administrador', 'atencion_cliente']);
      const cliente = state.clientes.find((c) => c.id === input.clienteId);
      if (!cliente) throw new ApiError(400, 'El cliente especificado no existe.', 'BAD_REQUEST');

      const year = new Date().getUTCFullYear();
      const codigo = nextCorrelative(
        state.proyectos.map((p) => p.codigo),
        `PRY-${year}-`,
      );
      const proyecto: StoredProyecto = {
        id: makeUuid(),
        clienteId: input.clienteId,
        codigo,
        nombre: input.nombre.trim(),
        descripcion: input.descripcion ?? null,
        estado: input.estado ?? 'planificacion',
        fechaEntregaEstimada: input.fechaEntregaEstimada ?? null,
        creadoPor: actor.id,
        creadoEn: new Date().toISOString(),
      };
      state.proyectos.push(proyecto);
      store.write(state);
      return { ...proyecto, clienteNombre: cliente.nombre };
    },

    async listMateriales(): Promise<MaterialRecord[]> {
      const state = store.read();
      const user = requireUser(state);
      return state.materiales.map((m) => {
        const rec: MaterialRecord = {
          id: m.id,
          codigo: m.codigo,
          nombre: m.nombre,
          categoria: m.categoria,
          unidad: m.unidad,
          activo: m.activo,
          actualizadoEn: m.actualizadoEn,
        };
        if (user.puedeVerCostos) rec.costoUnitarioUsd = m.costoUnitarioUsd;
        return rec;
      });
    },

    async createMaterial(input: CreateMaterialInput): Promise<MaterialRecord> {
      const state = store.read();
      requireAdmin(state);
      const codigo = input.codigo.trim().toUpperCase();
      if (state.materiales.some((m) => m.codigo.toUpperCase() === codigo)) {
        throw new ApiError(409, 'Ya existe un material con ese código.', 'CONFLICT');
      }
      const mat: StoredMaterial = {
        id: makeUuid(),
        codigo,
        nombre: input.nombre.trim(),
        categoria: input.categoria.trim().toLowerCase(),
        unidad: input.unidad.trim(),
        costoUnitarioUsd: roundUsd(input.costoUnitarioUsd),
        activo: input.activo !== false,
        actualizadoEn: new Date().toISOString(),
      };
      state.materiales.push(mat);
      store.write(state);
      return { ...mat };
    },

    async updateMaterial(id: string, input: UpdateMaterialInput): Promise<MaterialRecord> {
      const state = store.read();
      requireAdmin(state);
      const mat = state.materiales.find((m) => m.id === id);
      if (!mat) throw new ApiError(404, 'Material no encontrado.', 'NOT_FOUND');

      if (input.nombre !== undefined) mat.nombre = input.nombre.trim();
      if (input.categoria !== undefined) mat.categoria = input.categoria.trim().toLowerCase();
      if (input.unidad !== undefined) mat.unidad = input.unidad.trim();
      if (input.costoUnitarioUsd !== undefined) {
        mat.costoUnitarioUsd = roundUsd(input.costoUnitarioUsd);
      }
      if (input.activo !== undefined) mat.activo = input.activo;
      mat.actualizadoEn = new Date().toISOString();
      store.write(state);
      return { ...mat };
    },
  };

  const metrics: MetricsPort = {
    async getProgressMetrics(): Promise<ProgressMetrics> {
      const state = store.read();
      requireAdmin(state);

      const porComanda = state.comandas.map((c) => {
        const items = state.comandaItems.filter((i) => i.comandaId === c.id);
        return {
          id: c.id,
          codigo: c.codigo,
          titulo: c.titulo,
          proyectoNombre: state.proyectos.find((p) => p.id === c.proyectoId)?.nombre ?? '',
          clienteNombre: state.clientes.find((cl) => cl.id === c.clienteId)?.nombre ?? '',
          estado: c.estado,
          prioridad: c.prioridad,
          progresoPct: c.progresoPct,
          itemsTotal: items.length,
          itemsCompletados: items.filter((i) => i.estado === 'completado').length,
          itemsEnProgreso: items.filter((i) => i.estado === 'en_progreso').length,
          precioVentaUsd: c.precioVentaUsd,
        };
      });

      const porTrabajador = state.trabajadores
        .filter((w) => w.activo)
        .map((w) => {
          const items = state.comandaItems.filter((i) => i.trabajadorAsignadoId === w.id);
          const completados = items.filter((i) => i.estado === 'completado').length;
          return {
            trabajadorId: w.id,
            nombre: w.nombre,
            usuario: w.usuario,
            rolCodigo: w.rolCodigo,
            rolNombre: w.rolNombre,
            totalAsignados: items.length,
            completados,
            enProgreso: items.filter((i) => i.estado === 'en_progreso').length,
            pendientes: items.filter((i) => i.estado === 'pendiente').length,
            progresoPct: items.length > 0 ? Math.round((completados / items.length) * 100) : 0,
          };
        });

      const porRol = state.roles
        .slice()
        .sort((a, b) => a.ordenFlujo - b.ordenFlujo)
        .map((r) => {
          const items = state.comandaItems.filter((i) => i.rolId === r.id);
          const completados = items.filter((i) => i.estado === 'completado').length;
          return {
            rolCodigo: r.codigo,
            rolNombre: r.nombre,
            totalItems: items.length,
            completados,
            enProgreso: items.filter((i) => i.estado === 'en_progreso').length,
            pendientes: items.filter((i) => i.estado === 'pendiente').length,
            progresoPct: items.length > 0 ? Math.round((completados / items.length) * 100) : 0,
          };
        });

      const totalComandas = porComanda.length;
      const progresoPromedioPct =
        totalComandas > 0
          ? Math.round(porComanda.reduce((acc, c) => acc + c.progresoPct, 0) / totalComandas)
          : 0;

      return {
        resumen: {
          totalComandas,
          comandasEnProgreso: porComanda.filter((c) => c.estado === 'en_progreso').length,
          comandasListas: porComanda.filter((c) => c.estado === 'lista' || c.estado === 'entregada').length,
          progresoPromedioPct,
          totalItems: porComanda.reduce((acc, c) => acc + c.itemsTotal, 0),
          itemsCompletados: porComanda.reduce((acc, c) => acc + c.itemsCompletados, 0),
        },
        porComanda,
        porTrabajador,
        porRol,
      };
    },
  };

  return {
    tokenStore,
    auth,
    publicTracking,
    operations,
    catalog,
    metrics,
    resetDemoData: () => store.reset(),
  };
}
