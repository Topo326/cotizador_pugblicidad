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
  AdjuntoTipo,
  AuthUser,
  ClienteRecord,
  ComandaChecklistItem,
  ComandaDetail,
  ComandaEstadoGeneral,
  ComandaEtapaRecord,
  ComandaMaterialRecord,
  ComandaProductItem,
  ComandaSummary,
  CreateAdjuntoInput,
  CreateClienteInput,
  CreateComandaInput,
  CreateEmpleadoInput,
  CreateMaterialInput,
  CreateProyectoInput,
  EmpleadoSummary,
  EtapaEstado,
  LoginResult,
  MaterialRecord,
  ProgressMetrics,
  ProyectoRecord,
  PublicComandaView,
  RoleCode,
  RoleInfo,
  SesionEmpleadoRecord,
  UpdateEmpleadoInput,
  UpdateMaterialInput,
} from '../../domain/model/operations';
import { ApiError } from '../http/ApiClient';

const DEMO_STORAGE_KEY = 'pugblicidad_demo_ops_db_v5';
const DEMO_TOKEN_KEY = 'pugblicidad_demo_ops_token_v5';
const DEMO_STAFF_CODE = 'PUG-TALLER-2026';
const SEED_NOW = '2026-12-20T15:00:00.000Z';

interface StoredEmpleado {
  id: number;
  rolId: number;
  nombre: string;
  usuario: string;
  passwordHash: string;
  activo: boolean;
  createdAt: string;
}

interface StoredSesion {
  id: number;
  empleadoId: number;
  token: string;
  loginAt: string;
  logoutAt: string | null;
  expiresAt: string;
}

interface StoredCliente {
  id: number;
  nombre: string;
  documento: string | null;
  telefono: string | null;
  email: string | null;
  createdAt: string;
}

interface StoredProyecto {
  id: number;
  clienteId: number;
  nombre: string;
  descripcion: string | null;
  createdAt: string;
}

interface StoredComanda {
  id: number;
  codigoComanda: string;
  proyectoId: number;
  clienteId: number;
  estadoGeneral: ComandaEstadoGeneral;
  notasInternas: string | null;
  especificacion3dJson: string | null;
  margenPct: number;
  precioVentaUsd: number;
  createdAt: string;
  updatedAt: string;
}

interface StoredComandaItem {
  id: number;
  comandaId: number;
  producto: string;
  medida: string | null;
  cantidad: number;
  especificaciones: string | null;
}

interface StoredComandaEtapa {
  id: number;
  comandaId: number;
  rolId: number;
  nombreEtapa: string;
  orden: number;
  estado: EtapaEstado;
  iniciadaAt: string | null;
  completadaAt: string | null;
}

interface StoredComandaChecklist {
  id: number;
  etapaId: number;
  descripcion: string;
  completado: boolean;
  completadoPor: number | null;
  completadoAt: string | null;
}

interface StoredMaterial {
  id: number;
  nombre: string;
  unidad: string;
  costoUnitarioActual: number;
  activo: boolean;
}

interface StoredComandaMaterial {
  id: number;
  comandaId: number;
  materialId: number;
  cantidad: number;
  costoUnitarioSnapshot: number;
}

interface StoredAdjunto {
  id: number;
  comandaId: number;
  nombreArchivo: string;
  urlExterna: string;
  tipo: AdjuntoTipo;
  subidoPor: number | null;
  createdAt: string;
}

interface DemoDatabaseState {
  roles: RoleInfo[];
  empleados: StoredEmpleado[];
  sesiones: StoredSesion[];
  clientes: StoredCliente[];
  proyectos: StoredProyecto[];
  comandas: StoredComanda[];
  comandaItems: StoredComandaItem[];
  comandaEtapas: StoredComandaEtapa[];
  comandaChecklist: StoredComandaChecklist[];
  materiales: StoredMaterial[];
  comandaMateriales: StoredComandaMaterial[];
  adjuntos: StoredAdjunto[];
  seq: Record<string, number>;
}

function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

function demoHash(plain: string): string {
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

function nextId(state: DemoDatabaseState, table: string): number {
  const next = (state.seq[table] ?? 0) + 1;
  state.seq[table] = next;
  return next;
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

function computeProgressPct(
  checksTotal: number,
  checksCompletados: number,
  etapasTotal: number,
  etapasCompletadas: number,
): number {
  if (checksTotal > 0) return Math.round((checksCompletados / checksTotal) * 100);
  if (etapasTotal > 0) return Math.round((etapasCompletadas / etapasTotal) * 100);
  return 0;
}

function buildItemsResumen(
  items: ReadonlyArray<{ producto: string; medida: string | null; cantidad: number }>,
): string {
  return items
    .map((item) => `${item.cantidad}x ${item.producto}${item.medida ? ` (${item.medida})` : ''}`)
    .join(', ');
}

const COMANDA_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const COMANDA_CODE_LENGTH = 6;

function generateRandomComandaCode(): string {
  const bytes = new Uint8Array(COMANDA_CODE_LENGTH);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < COMANDA_CODE_LENGTH; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < COMANDA_CODE_LENGTH; i += 1) {
    suffix += COMANDA_CODE_ALPHABET[bytes[i]! % COMANDA_CODE_ALPHABET.length];
  }
  return `PUG-${suffix}`;
}

function nextCodigoComanda(comandas: StoredComanda[]): string {
  const existing = new Set(comandas.map((c) => c.codigoComanda.trim().toUpperCase()));
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const candidate = generateRandomComandaCode();
    if (!existing.has(candidate)) return candidate;
  }
  throw new ApiError(500, 'No se pudo generar un código único de comanda.', 'INTERNAL_SERVER_ERROR');
}

function maskClientName(name: string): string {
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
    { id: 1, codigo: 'administrador', nombre: 'Admin', descripcion: 'Control total del taller, empleados, costos, proyectos y comandas.', esAdmin: true, puedeCrearComandas: true, puedeVerCostos: true },
    { id: 2, codigo: 'atencion_cliente', nombre: 'Atención al cliente', descripcion: 'Recepción de pedidos, registro de comandas, seguimiento y entrega.', esAdmin: false, puedeCrearComandas: true, puedeVerCostos: false },
    { id: 3, codigo: 'disenador', nombre: 'Diseñador', descripcion: 'Diseño gráfico, ajuste de fotografías, vectorización y artes finales.', esAdmin: false, puedeCrearComandas: false, puedeVerCostos: false },
    { id: 4, codigo: 'plotter', nombre: 'Plotter', descripcion: 'Impresión y corte de vinilos, lonas banner, stickers y laminados.', esAdmin: false, puedeCrearComandas: false, puedeVerCostos: false },
    { id: 5, codigo: 'corte_laser', nombre: 'Corte Láser', descripcion: 'Corte y grabado láser de MDF, acrílico y piezas de precisión.', esAdmin: false, puedeCrearComandas: false, puedeVerCostos: false },
    { id: 6, codigo: 'dtf', nombre: 'DTF', descripcion: 'Impresión textil DTF, curado y entrega por metro.', esAdmin: false, puedeCrearComandas: false, puedeVerCostos: false },
    { id: 7, codigo: 'fabricador', nombre: 'Fabricador', descripcion: 'Ranurado de Alucobond, herrería, bastidores metálicos y fajas 3D.', esAdmin: false, puedeCrearComandas: false, puedeVerCostos: false },
    { id: 8, codigo: 'armador', nombre: 'Armador', descripcion: 'Ensamble de cuadros, letras corpóreas, módulos LED 12V y fuentes.', esAdmin: false, puedeCrearComandas: false, puedeVerCostos: false },
    { id: 9, codigo: 'ayudante_auxiliar', nombre: 'Ayudante auxiliar', descripcion: 'Apoyo operativo de taller, acabados, limpieza y embalaje.', esAdmin: false, puedeCrearComandas: false, puedeVerCostos: false },
    { id: 10, codigo: 'instalador', nombre: 'Instalador', descripcion: 'Montaje en sitio, nivelación, conexión eléctrica y entrega final.', esAdmin: false, puedeCrearComandas: false, puedeVerCostos: false },
  ];

  const empleados: StoredEmpleado[] = [
    { id: 1, rolId: 1, nombre: 'Admin Pugblicidad', usuario: 'admin', passwordHash: demoHash('Admin123!'), activo: true, createdAt: SEED_NOW },
    { id: 2, rolId: 2, nombre: 'Valeria Gómez', usuario: 'atencion', passwordHash: demoHash('Taller123!'), activo: true, createdAt: SEED_NOW },
    { id: 3, rolId: 3, nombre: 'Camila Rojas', usuario: 'disenador', passwordHash: demoHash('Taller123!'), activo: true, createdAt: SEED_NOW },
    { id: 4, rolId: 4, nombre: 'Diego Morales', usuario: 'plotter', passwordHash: demoHash('Taller123!'), activo: true, createdAt: SEED_NOW },
    { id: 5, rolId: 5, nombre: 'Mateo Navarro', usuario: 'corte_laser', passwordHash: demoHash('Taller123!'), activo: true, createdAt: SEED_NOW },
    { id: 6, rolId: 6, nombre: 'Sofía Mendoza', usuario: 'dtf', passwordHash: demoHash('Taller123!'), activo: true, createdAt: SEED_NOW },
    { id: 7, rolId: 7, nombre: 'Carlos Herrera', usuario: 'fabricador', passwordHash: demoHash('Taller123!'), activo: true, createdAt: SEED_NOW },
    { id: 8, rolId: 8, nombre: 'Miguel Ángel Torres', usuario: 'armador', passwordHash: demoHash('Taller123!'), activo: true, createdAt: SEED_NOW },
    { id: 9, rolId: 9, nombre: 'Luis Pérez', usuario: 'auxiliar', passwordHash: demoHash('Taller123!'), activo: true, createdAt: SEED_NOW },
    { id: 10, rolId: 10, nombre: 'Andrés Salazar', usuario: 'instalador', passwordHash: demoHash('Taller123!'), activo: true, createdAt: SEED_NOW },
  ];

  const materiales: StoredMaterial[] = [
    { id: 1, nombre: 'MDF', unidad: 'pliego', costoUnitarioActual: 22.0, activo: true },
    { id: 2, nombre: 'Acrílico', unidad: 'm2', costoUnitarioActual: 58.0, activo: true },
    { id: 3, nombre: 'Vinilo', unidad: 'm2', costoUnitarioActual: 12.0, activo: true },
    { id: 4, nombre: 'Alucobond', unidad: 'm2', costoUnitarioActual: 48.0, activo: true },
    { id: 5, nombre: 'Acero / Espejo', unidad: 'm2', costoUnitarioActual: 78.0, activo: true },
    { id: 6, nombre: 'PVC / Base', unidad: 'm2', costoUnitarioActual: 36.0, activo: true },
    { id: 7, nombre: 'Faja lineal', unidad: 'metro', costoUnitarioActual: 14.0, activo: true },
    { id: 8, nombre: 'Bastidor metálico', unidad: 'm2', costoUnitarioActual: 32.0, activo: true },
    { id: 9, nombre: 'Neón Flex 12V', unidad: 'metro', costoUnitarioActual: 18.0, activo: true },
    { id: 10, nombre: 'Módulo LED 12V', unidad: 'unidad', costoUnitarioActual: 0.65, activo: true },
    { id: 11, nombre: 'Fuente 12V 20A', unidad: 'unidad', costoUnitarioActual: 36.0, activo: true },
    { id: 12, nombre: 'Reflector LED 30W', unidad: 'unidad', costoUnitarioActual: 18.0, activo: true },
    { id: 13, nombre: 'Lona Banner', unidad: 'm2', costoUnitarioActual: 9.5, activo: true },
    { id: 14, nombre: 'Impresión DTF', unidad: 'metro', costoUnitarioActual: 11.0, activo: true },
  ];

  const clientes: StoredCliente[] = [
    { id: 1, nombre: 'Yeidibeth Esperanza', documento: '28.110.147', telefono: '+58 412 555 0147', email: 'yeidibeth@ejemplo.com', createdAt: SEED_NOW },
    { id: 2, nombre: 'Café Central C.A.', documento: 'J-40123456-0', telefono: '+58 414 555 0199', email: 'gerencia@cafecentral.com', createdAt: SEED_NOW },
    { id: 3, nombre: 'Darwin Villasmil', documento: '13.000.938', telefono: '+58 412 555 0938', email: 'darwin.villasmil@ejemplo.com', createdAt: SEED_NOW },
    { id: 4, nombre: 'Boutique Nova S.A.', documento: 'J-50234891-2', telefono: '+58 414 555 0891', email: 'compras@boutiquenova.com', createdAt: SEED_NOW },
    { id: 5, nombre: 'Clínica Dental Sonrisa', documento: 'J-41987654-1', telefono: '+58 412 555 0654', email: 'contacto@clinicasonrisa.com', createdAt: SEED_NOW },
  ];

  const proyectos: StoredProyecto[] = [
    { id: 1, clienteId: 1, nombre: 'Cuadros Decorativos en MDF', descripcion: 'Producción de cuadros fotográficos en MDF cortados en láser con laminado mate en vinilo.', createdAt: SEED_NOW },
    { id: 2, clienteId: 2, nombre: 'Fachada ACM + Corpóreos 3D', descripcion: 'Revestimiento exterior en Alucobond azul con letras corpóreas iluminadas, marquesina y reflectores.', createdAt: SEED_NOW },
    { id: 3, clienteId: 3, nombre: 'Cuadros Fotográficos en Acrílico', descripcion: 'Cuadros fotográficos en acrílico cristal con vinilo HD, corte láser de precisión y armado.', createdAt: SEED_NOW },
    { id: 4, clienteId: 4, nombre: 'Campaña Inauguración Nova', descripcion: 'Material promocional de lanzamiento: impresión DTF textil, lonas banner y stickers troquelados.', createdAt: SEED_NOW },
    { id: 5, clienteId: 5, nombre: 'Señalización Recepción Sonrisa', descripcion: 'Letrero luminoso Neón Flex para recepción y pendones informativos para sala de espera.', createdAt: SEED_NOW },
  ];

  const cmd1Costo = roundUsd(2 * 22.0 + 1.5 * 12.0); // 62.00
  const cmd2Costo = roundUsd(
    roundUsd(6.6 * 48.0) +
      roundUsd(1.68 * 58.0) +
      roundUsd(5.88 * 32.0) +
      roundUsd(182 * 0.65) +
      roundUsd(2 * 36.0) +
      roundUsd(4 * 18.0),
  );
  const cmd3Costo = roundUsd(1.5 * 58.0 + 1.5 * 12.0); // 105.00
  const cmd4Costo = roundUsd(6 * 11.0 + 4.5 * 9.5 + 2 * 12.0); // 132.75
  const cmd5Costo = roundUsd(8 * 18.0 + 0.7 * 58.0 + 1 * 36.0 + 3.2 * 9.5); // 251.00

  const comandas: StoredComanda[] = [
    {
      id: 1,
      codigoComanda: 'PUG-9X4K2M',
      proyectoId: 1,
      clienteId: 1,
      estadoGeneral: 'en_proceso',
      notasInternas: 'Verificar orientación vertical del cuadro 50x60 antes del laminado. Anticipo 50% confirmado.',
      especificacion3dJson: JSON.stringify({ jobType: 'cajaluz', text: 'CUADRO MDF', widthCm: 60, heightCm: 50, depthCm: 4, floorCm: 120, frontMaterial: 'acrilico', frontColor: '#C8A27A', sideColor: '#8B6B43', hasMarquee: false, led: { mode: 'none' }, floodlights: { enabled: false }, includeInstall: false }),
      margenPct: 45,
      precioVentaUsd: roundUsd(cmd1Costo * 1.45),
      createdAt: '2026-12-18T14:00:00.000Z',
      updatedAt: SEED_NOW,
    },
    {
      id: 2,
      codigoComanda: 'PUG-7R3N8V',
      proyectoId: 2,
      clienteId: 2,
      estadoGeneral: 'en_proceso',
      notasInternas: 'Validar altura real de acometida eléctrica antes del despacho. Instalación preferiblemente antes de las 9:00 AM.',
      especificacion3dJson: JSON.stringify(CAFE_CENTRAL_SPEC_3D),
      margenPct: 45,
      precioVentaUsd: roundUsd(cmd2Costo * 1.45),
      createdAt: '2026-12-17T10:00:00.000Z',
      updatedAt: SEED_NOW,
    },
    {
      id: 3,
      codigoComanda: 'PUG-5D8V3K',
      proyectoId: 3,
      clienteId: 3,
      estadoGeneral: 'en_proceso',
      notasInternas: 'Retirar film protector del acrílico justo antes del montaje final para evitar rayas.',
      especificacion3dJson: JSON.stringify({ jobType: 'cajaluz', text: 'ACRILICO', widthCm: 50, heightCm: 60, depthCm: 3, floorCm: 120, frontMaterial: 'acrilico', frontColor: '#E0F2FE', sideColor: '#94A3B8', hasMarquee: false, led: { mode: 'none' }, floodlights: { enabled: false }, includeInstall: false }),
      margenPct: 45,
      precioVentaUsd: roundUsd(cmd3Costo * 1.45),
      createdAt: '2026-12-19T10:30:00.000Z',
      updatedAt: SEED_NOW,
    },
    {
      id: 4,
      codigoComanda: 'PUG-3M6T9H',
      proyectoId: 4,
      clienteId: 4,
      estadoGeneral: 'en_proceso',
      notasInternas: 'Cliente necesita las franelas DTF listas primero para evento del viernes.',
      especificacion3dJson: JSON.stringify({ jobType: 'fachada', text: 'NOVA', widthCm: 300, heightCm: 150, depthCm: 6, floorCm: 220, acmColor: '#111827', hasMarquee: false, frontMaterial: 'alucobond', frontColor: '#F8AE10', sideColor: '#27272A', led: { mode: 'front' }, floodlights: { enabled: false } }),
      margenPct: 45,
      precioVentaUsd: roundUsd(cmd4Costo * 1.45),
      createdAt: '2026-12-18T09:00:00.000Z',
      updatedAt: SEED_NOW,
    },
    {
      id: 5,
      codigoComanda: 'PUG-8W2C4P',
      proyectoId: 5,
      clienteId: 5,
      estadoGeneral: 'completada',
      notasInternas: 'Orden finalizada y probada en banco 24 h. Pendiente coordinar retiro o entrega.',
      especificacion3dJson: JSON.stringify({ jobType: 'neon', text: 'SONRISA', widthCm: 140, heightCm: 50, depthCm: 3, floorCm: 150, frontMaterial: 'acrilico', frontColor: '#FFFFFF', sideColor: '#27272A', hasMarquee: false, floodlights: { enabled: false } }),
      margenPct: 45,
      precioVentaUsd: roundUsd(cmd5Costo * 1.45),
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: SEED_NOW,
    },
  ];

  const comandaItems: StoredComandaItem[] = [
    { id: 1, comandaId: 1, producto: 'Cuadro de fotografía en MDF', medida: '30x30 cm', cantidad: 2, especificaciones: 'Corte láser + laminado mate en vinilo' },
    { id: 2, comandaId: 1, producto: 'Cuadro de fotografía en MDF', medida: '50x60 cm', cantidad: 1, especificaciones: 'Marco biselado con gancho trasero' },
    { id: 3, comandaId: 2, producto: 'Fachada Alucobond + Corpóreos 3D', medida: '400x120 cm (faja 7 cm)', cantidad: 1, especificaciones: 'Alero 45 cm, LED cálido frontal + halo, 4 reflectores 30W' },
    { id: 4, comandaId: 3, producto: 'Cuadro de fotografía en acrílico', medida: '30x30 cm', cantidad: 2, especificaciones: 'Acrílico cristal con corte láser e impresión en vinilo HD' },
    { id: 5, comandaId: 3, producto: 'Cuadro de fotografía en acrílico', medida: '50x60 cm', cantidad: 1, especificaciones: 'Acabado brillante con separadores listos para colgar' },
    { id: 6, comandaId: 4, producto: 'Impresión DTF Textil', medida: '6 metros lineales', cantidad: 1, especificaciones: 'Listo para planchar en franelas negras de uniforme' },
    { id: 7, comandaId: 4, producto: 'Banner exterior en lona 13oz', medida: '150x300 cm', cantidad: 1, especificaciones: 'Dobladillo perimetral y ojales metálicos cada 50 cm' },
    { id: 8, comandaId: 4, producto: 'Stickers troquelados circulares', medida: '5x5 cm', cantidad: 200, especificaciones: 'Vinilo adhesivo laminado brillante para empaques' },
    { id: 9, comandaId: 5, producto: 'Letrero Neón Flex "SONRISA"', medida: '140x50 cm', cantidad: 1, especificaciones: 'Base acrílico transparente con separadores cromados' },
    { id: 10, comandaId: 5, producto: 'Pendón Roll-up', medida: '80x200 cm', cantidad: 2, especificaciones: 'Estructura aluminio con lona mate y bolso de transporte' },
  ];

  const comandaEtapas: StoredComandaEtapa[] = [
    { id: 1, comandaId: 1, rolId: 3, nombreEtapa: 'Diseño', orden: 1, estado: 'completada', iniciadaAt: '2026-12-18T15:00:00.000Z', completadaAt: '2026-12-18T17:30:00.000Z' },
    { id: 2, comandaId: 1, rolId: 4, nombreEtapa: 'Plotter impresión', orden: 2, estado: 'en_proceso', iniciadaAt: '2026-12-19T09:30:00.000Z', completadaAt: null },
    { id: 3, comandaId: 1, rolId: 5, nombreEtapa: 'Corte láser', orden: 3, estado: 'pendiente', iniciadaAt: null, completadaAt: null },
    { id: 4, comandaId: 1, rolId: 8, nombreEtapa: 'Armado', orden: 4, estado: 'pendiente', iniciadaAt: null, completadaAt: null },

    { id: 5, comandaId: 2, rolId: 3, nombreEtapa: 'Diseño', orden: 1, estado: 'completada', iniciadaAt: '2026-12-17T11:00:00.000Z', completadaAt: '2026-12-18T12:00:00.000Z' },
    { id: 6, comandaId: 2, rolId: 7, nombreEtapa: 'Fabricación', orden: 2, estado: 'en_proceso', iniciadaAt: '2026-12-19T08:30:00.000Z', completadaAt: null },
    { id: 7, comandaId: 2, rolId: 8, nombreEtapa: 'Armado', orden: 3, estado: 'pendiente', iniciadaAt: null, completadaAt: null },
    { id: 8, comandaId: 2, rolId: 10, nombreEtapa: 'Instalación', orden: 4, estado: 'pendiente', iniciadaAt: null, completadaAt: null },

    { id: 9, comandaId: 3, rolId: 3, nombreEtapa: 'Diseño', orden: 1, estado: 'completada', iniciadaAt: '2026-12-19T11:00:00.000Z', completadaAt: '2026-12-19T13:15:00.000Z' },
    { id: 10, comandaId: 3, rolId: 4, nombreEtapa: 'Plotter impresión', orden: 2, estado: 'pendiente', iniciadaAt: null, completadaAt: null },
    { id: 11, comandaId: 3, rolId: 5, nombreEtapa: 'Corte láser', orden: 3, estado: 'pendiente', iniciadaAt: null, completadaAt: null },
    { id: 12, comandaId: 3, rolId: 8, nombreEtapa: 'Armado', orden: 4, estado: 'pendiente', iniciadaAt: null, completadaAt: null },

    { id: 13, comandaId: 4, rolId: 3, nombreEtapa: 'Diseño', orden: 1, estado: 'completada', iniciadaAt: '2026-12-18T10:00:00.000Z', completadaAt: '2026-12-18T13:00:00.000Z' },
    { id: 14, comandaId: 4, rolId: 6, nombreEtapa: 'Impresión DTF', orden: 2, estado: 'en_proceso', iniciadaAt: '2026-12-19T09:00:00.000Z', completadaAt: null },
    { id: 15, comandaId: 4, rolId: 4, nombreEtapa: 'Plotter impresión', orden: 3, estado: 'pendiente', iniciadaAt: null, completadaAt: null },
    { id: 16, comandaId: 4, rolId: 9, nombreEtapa: 'Acabado y embalaje', orden: 4, estado: 'pendiente', iniciadaAt: null, completadaAt: null },

    { id: 17, comandaId: 5, rolId: 3, nombreEtapa: 'Diseño', orden: 1, estado: 'completada', iniciadaAt: '2026-12-12T11:00:00.000Z', completadaAt: '2026-12-12T16:00:00.000Z' },
    { id: 18, comandaId: 5, rolId: 7, nombreEtapa: 'Fabricación', orden: 2, estado: 'completada', iniciadaAt: '2026-12-13T09:00:00.000Z', completadaAt: '2026-12-13T17:00:00.000Z' },
    { id: 19, comandaId: 5, rolId: 8, nombreEtapa: 'Armado', orden: 3, estado: 'completada', iniciadaAt: '2026-12-14T09:00:00.000Z', completadaAt: '2026-12-14T15:00:00.000Z' },
    { id: 20, comandaId: 5, rolId: 10, nombreEtapa: 'Instalación', orden: 4, estado: 'completada', iniciadaAt: '2026-12-15T09:00:00.000Z', completadaAt: '2026-12-15T12:30:00.000Z' },
  ];

  const comandaChecklist: StoredComandaChecklist[] = [
    { id: 1, etapaId: 1, descripcion: 'Ajustar resolución de fotografías y márgenes de sangrado', completado: true, completadoPor: 3, completadoAt: '2026-12-18T16:45:00.000Z' },
    { id: 2, etapaId: 1, descripcion: 'Exportar vectores de corte para MDF 30x30 y 50x60', completado: true, completadoPor: 3, completadoAt: '2026-12-18T17:30:00.000Z' },
    { id: 3, etapaId: 2, descripcion: 'Imprimir vinilos fotográficos en alta definición', completado: true, completadoPor: 4, completadoAt: '2026-12-19T12:10:00.000Z' },
    { id: 4, etapaId: 2, descripcion: 'Laminar en frío y perfilar bordes', completado: false, completadoPor: null, completadoAt: null },
    { id: 5, etapaId: 3, descripcion: 'Cortar 2 bases MDF 30x30 y 1 base MDF 50x60', completado: false, completadoPor: null, completadoAt: null },
    { id: 6, etapaId: 3, descripcion: 'Lijar cantos y verificar escuadra', completado: false, completadoPor: null, completadoAt: null },
    { id: 7, etapaId: 4, descripcion: 'Aplicar vinilos laminados sobre MDF sin burbujas', completado: false, completadoPor: null, completadoAt: null },
    { id: 8, etapaId: 4, descripcion: 'Instalar colgadores y embalar para entrega', completado: false, completadoPor: null, completadoAt: null },

    { id: 9, etapaId: 5, descripcion: 'Vectorización 1:1 de logo CAFE CENTRAL y plano técnico ACM', completado: true, completadoPor: 3, completadoAt: '2026-12-17T16:00:00.000Z' },
    { id: 10, etapaId: 5, descripcion: 'Aprobación de render 3D nocturno con el cliente', completado: true, completadoPor: 3, completadoAt: '2026-12-18T12:00:00.000Z' },
    { id: 11, etapaId: 6, descripcion: 'Ranurado y plegado de paneles Alucobond', completado: true, completadoPor: 7, completadoAt: '2026-12-19T14:40:00.000Z' },
    { id: 12, etapaId: 6, descripcion: 'Armado de bastidor metálico y fajas 3D', completado: false, completadoPor: null, completadoAt: null },
    { id: 13, etapaId: 7, descripcion: 'Distribución de módulos LED 12V y fuentes', completado: false, completadoPor: null, completadoAt: null },
    { id: 14, etapaId: 7, descripcion: 'Prueba de encendido nocturno', completado: false, completadoPor: null, completadoAt: null },
    { id: 15, etapaId: 8, descripcion: 'Fijación con escuadras y nivelación en sitio', completado: false, completadoPor: null, completadoAt: null },
    { id: 16, etapaId: 8, descripcion: 'Entrega y fotos finales', completado: false, completadoPor: null, completadoAt: null },

    { id: 17, etapaId: 9, descripcion: 'Ajuste de color y encuadre de fotografías para acrílico', completado: true, completadoPor: 3, completadoAt: '2026-12-19T12:30:00.000Z' },
    { id: 18, etapaId: 9, descripcion: 'Exportar vectores de corte láser 30x30 y 50x60', completado: true, completadoPor: 3, completadoAt: '2026-12-19T13:15:00.000Z' },
    { id: 19, etapaId: 10, descripcion: 'Imprimir vinilos fotográficos HD para 2× 30x30 y 1× 50x60', completado: false, completadoPor: null, completadoAt: null },
    { id: 20, etapaId: 10, descripcion: 'Laminar y revisar ausencia de defectos de tinta', completado: false, completadoPor: null, completadoAt: null },
    { id: 21, etapaId: 11, descripcion: 'Cortar 2 placas de acrílico 30x30 y 1 placa 50x60', completado: false, completadoPor: null, completadoAt: null },
    { id: 22, etapaId: 11, descripcion: 'Pulir cantos y perforar fijaciones', completado: false, completadoPor: null, completadoAt: null },
    { id: 23, etapaId: 12, descripcion: 'Montar vinilo sobre acrílico sin burbujas', completado: false, completadoPor: null, completadoAt: null },
    { id: 24, etapaId: 12, descripcion: 'Control final, protección de caras y embalaje', completado: false, completadoPor: null, completadoAt: null },

    { id: 25, etapaId: 13, descripcion: 'Montar mesa de impresión DTF de 6 metros', completado: true, completadoPor: 3, completadoAt: '2026-12-18T11:30:00.000Z' },
    { id: 26, etapaId: 13, descripcion: 'Aprobar arte final de banner y troquel de stickers', completado: true, completadoPor: 3, completadoAt: '2026-12-18T13:00:00.000Z' },
    { id: 27, etapaId: 14, descripcion: 'Imprimir rollo DTF de 6 m con cama blanca', completado: true, completadoPor: 6, completadoAt: '2026-12-19T11:20:00.000Z' },
    { id: 28, etapaId: 14, descripcion: 'Aplicar polvo poliamida y curar en horno', completado: false, completadoPor: null, completadoAt: null },
    { id: 29, etapaId: 15, descripcion: 'Imprimir banner 150x300 cm en lona 13oz', completado: false, completadoPor: null, completadoAt: null },
    { id: 30, etapaId: 15, descripcion: 'Imprimir y troquelar 200 stickers circulares', completado: false, completadoPor: null, completadoAt: null },
    { id: 31, etapaId: 16, descripcion: 'Colocar ojales metálicos al banner y depilar stickers', completado: false, completadoPor: null, completadoAt: null },
    { id: 32, etapaId: 16, descripcion: 'Empacar rollo DTF, banner y stickers por separado', completado: false, completadoPor: null, completadoAt: null },

    { id: 33, etapaId: 17, descripcion: 'Trazar recorrido de manguera Neón Flex', completado: true, completadoPor: 3, completadoAt: '2026-12-12T14:00:00.000Z' },
    { id: 34, etapaId: 17, descripcion: 'Preparar artes 80x200 cm para 2 pendones Roll-up', completado: true, completadoPor: 3, completadoAt: '2026-12-12T16:00:00.000Z' },
    { id: 35, etapaId: 18, descripcion: 'Ranurar base de acrílico y preparar perforaciones', completado: true, completadoPor: 7, completadoAt: '2026-12-13T13:00:00.000Z' },
    { id: 36, etapaId: 18, descripcion: 'Soldar circuitos Neón Flex 12V y prueba de polaridad', completado: true, completadoPor: 7, completadoAt: '2026-12-13T17:00:00.000Z' },
    { id: 37, etapaId: 19, descripcion: 'Ensamblar 2 estructuras Roll-up con lonas tensadas', completado: true, completadoPor: 8, completadoAt: '2026-12-14T12:00:00.000Z' },
    { id: 38, etapaId: 19, descripcion: 'Prueba continua de encendido Neón Flex 12V', completado: true, completadoPor: 8, completadoAt: '2026-12-14T15:00:00.000Z' },
    { id: 39, etapaId: 20, descripcion: 'Fijar letrero en recepción con separadores cromados', completado: true, completadoPor: 10, completadoAt: '2026-12-15T11:15:00.000Z' },
    { id: 40, etapaId: 20, descripcion: 'Ubicar pendones y validar conformidad con recepción', completado: true, completadoPor: 10, completadoAt: '2026-12-15T12:30:00.000Z' },
  ];

  const comandaMateriales: StoredComandaMaterial[] = [
    { id: 1, comandaId: 1, materialId: 1, cantidad: 2, costoUnitarioSnapshot: 22.0 },
    { id: 2, comandaId: 1, materialId: 3, cantidad: 1.5, costoUnitarioSnapshot: 12.0 },

    { id: 3, comandaId: 2, materialId: 4, cantidad: 6.6, costoUnitarioSnapshot: 48.0 },
    { id: 4, comandaId: 2, materialId: 2, cantidad: 1.68, costoUnitarioSnapshot: 58.0 },
    { id: 5, comandaId: 2, materialId: 8, cantidad: 5.88, costoUnitarioSnapshot: 32.0 },
    { id: 6, comandaId: 2, materialId: 10, cantidad: 182, costoUnitarioSnapshot: 0.65 },
    { id: 7, comandaId: 2, materialId: 11, cantidad: 2, costoUnitarioSnapshot: 36.0 },
    { id: 8, comandaId: 2, materialId: 12, cantidad: 4, costoUnitarioSnapshot: 18.0 },

    { id: 9, comandaId: 3, materialId: 2, cantidad: 1.5, costoUnitarioSnapshot: 58.0 },
    { id: 10, comandaId: 3, materialId: 3, cantidad: 1.5, costoUnitarioSnapshot: 12.0 },

    { id: 11, comandaId: 4, materialId: 14, cantidad: 6, costoUnitarioSnapshot: 11.0 },
    { id: 12, comandaId: 4, materialId: 13, cantidad: 4.5, costoUnitarioSnapshot: 9.5 },
    { id: 13, comandaId: 4, materialId: 3, cantidad: 2, costoUnitarioSnapshot: 12.0 },

    { id: 14, comandaId: 5, materialId: 9, cantidad: 8, costoUnitarioSnapshot: 18.0 },
    { id: 15, comandaId: 5, materialId: 2, cantidad: 0.7, costoUnitarioSnapshot: 58.0 },
    { id: 16, comandaId: 5, materialId: 11, cantidad: 1, costoUnitarioSnapshot: 36.0 },
    { id: 17, comandaId: 5, materialId: 13, cantidad: 3.2, costoUnitarioSnapshot: 9.5 },
  ];

  const adjuntos: StoredAdjunto[] = [
    { id: 1, comandaId: 1, nombreArchivo: 'Artes_Cuadros_MDF_Final.pdf', urlExterna: 'https://drive.google.com/drive/folders/demo-cmd-0001-diseno', tipo: 'diseno', subidoPor: 3, createdAt: SEED_NOW },
    { id: 2, comandaId: 1, nombreArchivo: 'Referencia_Fotos_Cliente.jpg', urlExterna: 'https://drive.google.com/file/d/demo-cmd-0001-ref/view', tipo: 'referencia', subidoPor: 2, createdAt: SEED_NOW },
    { id: 3, comandaId: 1, nombreArchivo: 'Comprobante_Anticipo_50pct.pdf', urlExterna: 'https://drive.google.com/file/d/demo-cmd-0001-pago/view', tipo: 'comprobante', subidoPor: 2, createdAt: SEED_NOW },

    { id: 4, comandaId: 2, nombreArchivo: 'Plano_Fachada_Cafe_Central.pdf', urlExterna: 'https://drive.google.com/file/d/demo-cmd-0002-plano/view', tipo: 'diseno', subidoPor: 3, createdAt: SEED_NOW },
    { id: 5, comandaId: 2, nombreArchivo: 'Foto_Fachada_Actual.jpg', urlExterna: 'https://drive.google.com/file/d/demo-cmd-0002-foto/view', tipo: 'referencia', subidoPor: 2, createdAt: SEED_NOW },
    { id: 6, comandaId: 2, nombreArchivo: 'Comprobante_Anticipo_Cafe.pdf', urlExterna: 'https://drive.google.com/file/d/demo-cmd-0002-pago/view', tipo: 'comprobante', subidoPor: 2, createdAt: SEED_NOW },

    { id: 7, comandaId: 3, nombreArchivo: 'Artes_Cuadros_Acrilico_Darwin.pdf', urlExterna: 'https://drive.google.com/drive/folders/demo-cmd-0003-diseno', tipo: 'diseno', subidoPor: 3, createdAt: SEED_NOW },
    { id: 8, comandaId: 3, nombreArchivo: 'Referencias_Fotos_Darwin.jpg', urlExterna: 'https://drive.google.com/file/d/demo-cmd-0003-ref/view', tipo: 'referencia', subidoPor: 2, createdAt: SEED_NOW },
    { id: 9, comandaId: 3, nombreArchivo: 'Comprobante_Anticipo_Darwin.pdf', urlExterna: 'https://drive.google.com/file/d/demo-cmd-0003-pago/view', tipo: 'comprobante', subidoPor: 2, createdAt: SEED_NOW },

    { id: 10, comandaId: 4, nombreArchivo: 'Mesa_DTF_y_Banner_Nova.pdf', urlExterna: 'https://drive.google.com/drive/folders/demo-cmd-0004-diseno', tipo: 'diseno', subidoPor: 3, createdAt: SEED_NOW },
    { id: 11, comandaId: 5, nombreArchivo: 'Artes_Neon_y_Rollup_Sonrisa.pdf', urlExterna: 'https://drive.google.com/file/d/demo-cmd-0005-diseno/view', tipo: 'diseno', subidoPor: 3, createdAt: SEED_NOW },
  ];

  return {
    roles,
    empleados,
    sesiones: [],
    clientes,
    proyectos,
    comandas,
    comandaItems,
    comandaEtapas,
    comandaChecklist,
    materiales,
    comandaMateriales,
    adjuntos,
    seq: {
      roles: 10,
      empleados: 10,
      sesiones: 0,
      clientes: 5,
      proyectos: 5,
      comandas: 5,
      comandaItems: 10,
      comandaEtapas: 20,
      comandaChecklist: 40,
      materiales: 14,
      comandaMateriales: 17,
      adjuntos: 11,
    },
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
      if (raw) return JSON.parse(raw) as DemoDatabaseState;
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
      // Ignore storage errors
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

function buildAuthUser(state: DemoDatabaseState, emp: StoredEmpleado): AuthUser {
  const role = state.roles.find((r) => r.id === emp.rolId);
  if (!role) throw new ApiError(401, 'Rol inválido.', 'UNAUTHORIZED');
  return {
    id: emp.id,
    rolId: role.id,
    rolCodigo: role.codigo,
    rolNombre: role.nombre,
    nombre: emp.nombre,
    usuario: emp.usuario,
    esAdmin: role.esAdmin,
    puedeCrearComandas: role.puedeCrearComandas,
    puedeVerCostos: role.puedeVerCostos,
    activo: emp.activo,
  };
}

function mapEmpleadoSummary(state: DemoDatabaseState, emp: StoredEmpleado): EmpleadoSummary {
  const role = state.roles.find((r) => r.id === emp.rolId)!;
  return {
    id: emp.id,
    rolId: emp.rolId,
    rolCodigo: role.codigo,
    rolNombre: role.nombre,
    nombre: emp.nombre,
    usuario: emp.usuario,
    activo: emp.activo,
    createdAt: emp.createdAt,
  };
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
      (s) => s.token === token && s.logoutAt === null && s.expiresAt > now,
    );
    if (!session) throw new ApiError(401, 'Sesión expirada o revocada.', 'UNAUTHORIZED');
    const emp = state.empleados.find((e) => e.id === session.empleadoId && e.activo);
    if (!emp) throw new ApiError(401, 'Usuario inactivo o inválido.', 'UNAUTHORIZED');
    return buildAuthUser(state, emp);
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

  const resolveRole = (state: DemoDatabaseState, rolId?: number, rolCodigo?: RoleCode): RoleInfo => {
    const role =
      rolId !== undefined
        ? state.roles.find((r) => r.id === rolId)
        : rolCodigo !== undefined
          ? state.roles.find((r) => r.codigo === rolCodigo)
          : undefined;
    if (!role) throw new ApiError(400, 'El rol especificado no existe.', 'BAD_REQUEST');
    return role;
  };

  const assertEmployeeAccess = (state: DemoDatabaseState, comandaId: number, user: AuthUser): void => {
    if (user.esAdmin || user.puedeCrearComandas) return;
    const assigned = state.comandaEtapas.some(
      (e) => e.comandaId === comandaId && e.rolId === user.rolId,
    );
    if (!assigned) {
      throw new ApiError(403, 'No tienes etapas asignadas en esta comanda.', 'FORBIDDEN');
    }
  };

  const mapSummary = (
    state: DemoDatabaseState,
    c: StoredComanda,
    canSeeCosts: boolean,
  ): ComandaSummary => {
    const proyecto = state.proyectos.find((p) => p.id === c.proyectoId);
    const cliente = state.clientes.find((cl) => cl.id === c.clienteId);
    const items = state.comandaItems.filter((i) => i.comandaId === c.id);
    const etapas = state.comandaEtapas.filter((e) => e.comandaId === c.id);
    const etapaIds = new Set(etapas.map((e) => e.id));
    const checks = state.comandaChecklist.filter((ck) => etapaIds.has(ck.etapaId));
    const etapasCompletadas = etapas.filter((e) => e.estado === 'completada').length;
    const checksCompletados = checks.filter((ck) => ck.completado).length;
    const costoMateriales = roundUsd(
      state.comandaMateriales
        .filter((m) => m.comandaId === c.id)
        .reduce((acc, m) => acc + roundUsd(m.cantidad * m.costoUnitarioSnapshot), 0),
    );

    const summary: ComandaSummary = {
      id: c.id,
      codigoComanda: c.codigoComanda,
      proyectoId: c.proyectoId,
      proyectoNombre: proyecto?.nombre ?? '',
      clienteId: c.clienteId,
      clienteNombre: cliente?.nombre ?? '',
      estadoGeneral: c.estadoGeneral,
      notasInternas: c.notasInternas,
      itemsResumen: buildItemsResumen(items),
      progresoPct: computeProgressPct(
        checks.length,
        checksCompletados,
        etapas.length,
        etapasCompletadas,
      ),
      etapasTotal: etapas.length,
      etapasCompletadas,
      checksTotal: checks.length,
      checksCompletados,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };

    if (canSeeCosts) {
      summary.costoMaterialesUsd = costoMateriales;
      summary.margenPct = c.margenPct;
      summary.precioVentaUsd = c.precioVentaUsd;
    }

    return summary;
  };

  const mapDetail = (
    state: DemoDatabaseState,
    c: StoredComanda,
    user: AuthUser,
  ): ComandaDetail => {
    assertEmployeeAccess(state, c.id, user);

    const items: ComandaProductItem[] = state.comandaItems
      .filter((i) => i.comandaId === c.id)
      .map((i) => ({ ...i }));

    const etapas: ComandaEtapaRecord[] = state.comandaEtapas
      .filter((e) => e.comandaId === c.id)
      .sort((a, b) => a.orden - b.orden || a.id - b.id)
      .map((e) => {
        const role = state.roles.find((r) => r.id === e.rolId)!;
        const checklist: ComandaChecklistItem[] = state.comandaChecklist
          .filter((ck) => ck.etapaId === e.id)
          .sort((a, b) => a.id - b.id)
          .map((ck) => ({
            ...ck,
            completadoPorNombre:
              state.empleados.find((emp) => emp.id === ck.completadoPor)?.nombre ?? null,
          }));
        return {
          ...e,
          rolCodigo: role.codigo,
          rolNombre: role.nombre,
          checksTotal: checklist.length,
          checksCompletados: checklist.filter((ck) => ck.completado).length,
          checklist,
        };
      });

    const materiales: ComandaMaterialRecord[] = state.comandaMateriales
      .filter((m) => m.comandaId === c.id)
      .map((m) => {
        const mat = state.materiales.find((x) => x.id === m.materialId)!;
        const rec: ComandaMaterialRecord = {
          id: m.id,
          comandaId: m.comandaId,
          materialId: m.materialId,
          materialNombre: mat?.nombre ?? '',
          unidad: mat?.unidad ?? '',
          cantidad: m.cantidad,
        };
        if (user.puedeVerCostos) {
          rec.costoUnitarioSnapshot = m.costoUnitarioSnapshot;
          rec.subtotalSnapshot = roundUsd(m.cantidad * m.costoUnitarioSnapshot);
        }
        return rec;
      });

    const canSeeComprobantes = user.esAdmin || user.puedeCrearComandas;
    const adjuntos: AdjuntoRecord[] = state.adjuntos
      .filter((a) => a.comandaId === c.id && (canSeeComprobantes || a.tipo !== 'comprobante'))
      .map((a) => ({
        ...a,
        subidoPorNombre: state.empleados.find((emp) => emp.id === a.subidoPor)?.nombre ?? null,
      }));

    return {
      ...mapSummary(state, c, user.puedeVerCostos),
      especificacion3dJson: c.especificacion3dJson,
      items,
      etapas,
      materiales,
      adjuntos,
    };
  };

  const auth: AuthPort = {
    async verifyStaffAccessCode(code: string): Promise<void> {
      if (code.trim().toUpperCase() !== DEMO_STAFF_CODE) {
        throw new ApiError(401, 'Código de acceso incorrecto.', 'UNAUTHORIZED');
      }
    },

    async login(usuario: string, password: string): Promise<LoginResult> {
      const state = store.read();
      const emp = state.empleados.find(
        (e) => e.usuario.toLowerCase() === usuario.trim().toLowerCase(),
      );
      if (!emp || !emp.activo || emp.passwordHash !== demoHash(password)) {
        throw new ApiError(401, 'Credenciales inválidas o usuario inactivo.', 'UNAUTHORIZED');
      }

      const token = `demo_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
      const loginAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      state.sesiones.push({
        id: nextId(state, 'sesiones'),
        empleadoId: emp.id,
        token,
        loginAt,
        logoutAt: null,
        expiresAt,
      });
      store.write(state);

      return { token, loginAt, expiresAt, user: buildAuthUser(state, emp) };
    },

    async logout(): Promise<void> {
      const token = store.getToken();
      if (!token) return;
      const state = store.read();
      const session = state.sesiones.find((s) => s.token === token && s.logoutAt === null);
      if (session) {
        session.logoutAt = new Date().toISOString();
        store.write(state);
      }
    },

    async me(): Promise<AuthUser> {
      return requireUser(store.read());
    },
  };

  const publicTracking: PublicTrackingPort = {
    async lookupByCodigo(codigo: string): Promise<PublicComandaView> {
      const state = store.read();
      const normalized = codigo.trim().toUpperCase();
      const comanda = state.comandas.find((c) => c.codigoComanda.trim().toUpperCase() === normalized);
      if (!comanda) {
        throw new ApiError(404, 'No se encontró una comanda con ese código.', 'NOT_FOUND');
      }

      const proyecto = state.proyectos.find((p) => p.id === comanda.proyectoId);
      const cliente = state.clientes.find((cl) => cl.id === comanda.clienteId);
      const items = state.comandaItems
        .filter((i) => i.comandaId === comanda.id)
        .map((i) => ({
          id: i.id,
          producto: i.producto,
          medida: i.medida,
          cantidad: i.cantidad,
          especificaciones: i.especificaciones,
        }));

      let totalChecks = 0;
      let totalChecksDone = 0;
      const etapas = state.comandaEtapas
        .filter((e) => e.comandaId === comanda.id)
        .sort((a, b) => a.orden - b.orden || a.id - b.id)
        .map((e) => {
          const checklist = state.comandaChecklist
            .filter((ck) => ck.etapaId === e.id)
            .sort((a, b) => a.id - b.id)
            .map((ck) => ({
              descripcion: ck.descripcion,
              completado: ck.completado,
              completadoAt: ck.completadoAt,
            }));
          totalChecks += checklist.length;
          const done = checklist.filter((ck) => ck.completado).length;
          totalChecksDone += done;
          return {
            id: e.id,
            orden: e.orden,
            nombreEtapa: e.nombreEtapa,
            estado: e.estado,
            iniciadaAt: e.iniciadaAt,
            completadaAt: e.completadaAt,
            checksTotal: checklist.length,
            checksCompletados: done,
            checklist,
          };
        });

      const adjuntos = state.adjuntos
        .filter((a) => a.comandaId === comanda.id && (a.tipo === 'diseno' || a.tipo === 'referencia'))
        .map((a) => ({
          nombreArchivo: a.nombreArchivo,
          urlExterna: a.urlExterna,
          tipo: a.tipo as 'diseno' | 'referencia',
          createdAt: a.createdAt,
        }));

      const etapasCompletadas = etapas.filter((e) => e.estado === 'completada').length;

      return {
        codigoComanda: comanda.codigoComanda,
        estadoGeneral: comanda.estadoGeneral,
        progresoPct: computeProgressPct(
          totalChecks,
          totalChecksDone,
          etapas.length,
          etapasCompletadas,
        ),
        proyectoNombre: proyecto?.nombre ?? '',
        clienteNombre: maskClientName(cliente?.nombre ?? ''),
        createdAt: comanda.createdAt,
        updatedAt: comanda.updatedAt,
        especificacion3dJson: comanda.especificacion3dJson,
        items,
        etapas,
        adjuntos,
      };
    },
  };

  const operations: OperationsPort = {
    async listComandas(): Promise<ComandaSummary[]> {
      const state = store.read();
      const user = requireUser(state);
      const canSeeAll = user.esAdmin || user.puedeCrearComandas;
      const list = canSeeAll
        ? state.comandas
        : state.comandas.filter((c) =>
            state.comandaEtapas.some(
              (e) => e.comandaId === c.id && e.rolId === user.rolId && e.estado !== 'completada',
            ),
          );
      return list
        .slice()
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id)
        .map((c) => mapSummary(state, c, user.puedeVerCostos));
    },

    async getComandaDetail(id: number): Promise<ComandaDetail> {
      const state = store.read();
      const user = requireUser(state);
      const comanda = state.comandas.find((c) => c.id === id);
      if (!comanda) throw new ApiError(404, 'Comanda no encontrada.', 'NOT_FOUND');
      return mapDetail(state, comanda, user);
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
      const comandaId = nextId(state, 'comandas');
      const codigoComanda = nextCodigoComanda(state.comandas);

      const newMats: StoredComandaMaterial[] = (input.materiales ?? []).map((mInput) => {
        if (!Number.isFinite(mInput.cantidad) || mInput.cantidad <= 0) {
          throw new ApiError(400, 'La cantidad de cada material debe ser mayor que 0.', 'BAD_REQUEST');
        }
        const mat = state.materiales.find((m) => m.id === mInput.materialId);
        if (!mat) throw new ApiError(400, 'El material especificado no existe.', 'BAD_REQUEST');
        return {
          id: nextId(state, 'comandaMateriales'),
          comandaId,
          materialId: mat.id,
          cantidad: mInput.cantidad,
          costoUnitarioSnapshot: mat.costoUnitarioActual,
        };
      });

      const costoMateriales = roundUsd(
        newMats.reduce((acc, m) => acc + roundUsd(m.cantidad * m.costoUnitarioSnapshot), 0),
      );
      const margenPct = actor.puedeVerCostos
        ? roundUsd(Math.max(0, input.margenPct ?? 0))
        : newMats.length > 0
          ? 45
          : 0;
      const precioVentaUsd =
        input.precioVentaUsd !== undefined
          ? roundUsd(Math.max(0, input.precioVentaUsd))
          : roundUsd(costoMateriales * (1 + margenPct / 100));

      const comanda: StoredComanda = {
        id: comandaId,
        codigoComanda,
        proyectoId: input.proyectoId,
        clienteId,
        estadoGeneral: 'pendiente',
        notasInternas: input.notasInternas ?? null,
        especificacion3dJson: input.especificacion3dJson ?? null,
        margenPct,
        precioVentaUsd,
        createdAt: now,
        updatedAt: now,
      };
      state.comandas.push(comanda);

      for (const item of input.items ?? []) {
        state.comandaItems.push({
          id: nextId(state, 'comandaItems'),
          comandaId,
          producto: item.producto.trim(),
          medida: item.medida ?? null,
          cantidad: item.cantidad ?? 1,
          especificaciones: item.especificaciones ?? null,
        });
      }

      (input.etapas ?? []).forEach((etapa, idx) => {
        const role = resolveRole(state, etapa.rolId, etapa.rolCodigo);
        const etapaId = nextId(state, 'comandaEtapas');
        state.comandaEtapas.push({
          id: etapaId,
          comandaId,
          rolId: role.id,
          nombreEtapa: etapa.nombreEtapa.trim(),
          orden: etapa.orden ?? idx + 1,
          estado: 'pendiente',
          iniciadaAt: null,
          completadaAt: null,
        });
        for (const desc of etapa.checklist ?? []) {
          if (desc.trim().length > 0) {
            state.comandaChecklist.push({
              id: nextId(state, 'comandaChecklist'),
              etapaId,
              descripcion: desc.trim(),
              completado: false,
              completadoPor: null,
              completadoAt: null,
            });
          }
        }
      });

      state.comandaMateriales.push(...newMats);

      for (const adj of input.adjuntos ?? []) {
        state.adjuntos.push({
          id: nextId(state, 'adjuntos'),
          comandaId,
          nombreArchivo: adj.nombreArchivo.trim(),
          urlExterna: validateHttpUrl(adj.urlExterna),
          tipo: adj.tipo,
          subidoPor: actor.id,
          createdAt: now,
        });
      }

      store.write(state);
      return mapDetail(state, comanda, actor);
    },

    async reopenEtapa(
      comandaId: number,
      etapaId: number,
      motivo?: string,
    ): Promise<ComandaDetail> {
      const state = store.read();
      const actor = requireAdmin(state);
      const comanda = state.comandas.find((c) => c.id === comandaId);
      const etapa = state.comandaEtapas.find((e) => e.id === etapaId);
      if (!comanda || !etapa || etapa.comandaId !== comandaId) {
        throw new ApiError(404, 'Etapa no encontrada en esta comanda.', 'NOT_FOUND');
      }
      const now = new Date().toISOString();
      for (const ck of state.comandaChecklist.filter((c) => c.etapaId === etapa.id)) {
        ck.completado = false;
        ck.completadoPor = null;
        ck.completadoAt = null;
      }
      etapa.estado = 'en_proceso';
      etapa.iniciadaAt = etapa.iniciadaAt ?? now;
      etapa.completadaAt = null;
      const clean = motivo?.trim();
      if (clean) {
        const entry = `[Devolución Admin — ${etapa.nombreEtapa}]: ${clean}`;
        comanda.notasInternas = comanda.notasInternas ? `${comanda.notasInternas}\n${entry}` : entry;
      }
      if (comanda.estadoGeneral !== 'entregada') comanda.estadoGeneral = 'en_proceso';
      comanda.updatedAt = now;
      store.write(state);
      return mapDetail(state, comanda, actor);
    },

    async setModelo3d(comandaId: number, especificacion3dJson: string): Promise<ComandaDetail> {
      const state = store.read();
      const actor = requireAdmin(state);
      const comanda = state.comandas.find((c) => c.id === comandaId);
      if (!comanda) throw new ApiError(404, 'Comanda no encontrada.', 'NOT_FOUND');
      comanda.especificacion3dJson = especificacion3dJson;
      comanda.updatedAt = new Date().toISOString();
      store.write(state);
      return mapDetail(state, comanda, actor);
    },

    async updateComandaEstado(
      comandaId: number,
      estadoGeneral: ComandaEstadoGeneral,
    ): Promise<ComandaDetail> {
      const state = store.read();
      const actor = requireAdmin(state);
      const comanda = state.comandas.find((c) => c.id === comandaId);
      if (!comanda) throw new ApiError(404, 'Comanda no encontrada.', 'NOT_FOUND');
      comanda.estadoGeneral = estadoGeneral;
      comanda.updatedAt = new Date().toISOString();
      store.write(state);
      return mapDetail(state, comanda, actor);
    },

    async toggleChecklistItem(
      comandaId: number,
      checkId: number,
      completado: boolean,
    ): Promise<ComandaDetail> {
      const state = store.read();
      const actor = requireUser(state);
      const check = state.comandaChecklist.find((ck) => ck.id === checkId);
      if (!check) throw new ApiError(404, 'Ítem de checklist no encontrado.', 'NOT_FOUND');
      const etapa = state.comandaEtapas.find((e) => e.id === check.etapaId);
      if (!etapa || etapa.comandaId !== comandaId) {
        throw new ApiError(404, 'Ítem de checklist no encontrado en esta comanda.', 'NOT_FOUND');
      }
      if (!actor.esAdmin && actor.rolId !== etapa.rolId) {
        throw new ApiError(403, 'No tienes permisos para marcar el checklist de una etapa de otro rol.', 'FORBIDDEN');
      }

      const comanda = state.comandas.find((c) => c.id === comandaId);
      if (!comanda) throw new ApiError(404, 'Comanda no encontrada.', 'NOT_FOUND');

      const now = new Date().toISOString();
      check.completado = completado;
      check.completadoPor = completado ? actor.id : null;
      check.completadoAt = completado ? now : null;

      const stageChecks = state.comandaChecklist.filter((ck) => ck.etapaId === etapa.id);
      const done = stageChecks.filter((ck) => ck.completado).length;
      if (stageChecks.length > 0 && done === stageChecks.length) {
        etapa.estado = 'completada';
        etapa.iniciadaAt = etapa.iniciadaAt ?? now;
        etapa.completadaAt = now;
      } else if (done > 0) {
        etapa.estado = 'en_proceso';
        etapa.iniciadaAt = etapa.iniciadaAt ?? now;
        etapa.completadaAt = null;
      } else {
        etapa.estado = 'pendiente';
        etapa.completadaAt = null;
      }

      if (comanda.estadoGeneral !== 'entregada') {
        const allStages = state.comandaEtapas.filter((e) => e.comandaId === comandaId);
        if (allStages.length > 0 && allStages.every((s) => s.estado === 'completada')) {
          comanda.estadoGeneral = 'completada';
        } else if (allStages.some((s) => s.estado === 'en_proceso' || s.estado === 'completada')) {
          comanda.estadoGeneral = 'en_proceso';
        } else {
          comanda.estadoGeneral = 'pendiente';
        }
      }
      comanda.updatedAt = now;
      store.write(state);
      return mapDetail(state, comanda, actor);
    },

    async addAdjunto(comandaId: number, input: CreateAdjuntoInput): Promise<AdjuntoRecord> {
      const state = store.read();
      const actor = requireUser(state);
      if (!state.comandas.some((c) => c.id === comandaId)) {
        throw new ApiError(404, 'Comanda no encontrada.', 'NOT_FOUND');
      }
      assertEmployeeAccess(state, comandaId, actor);

      const adj: StoredAdjunto = {
        id: nextId(state, 'adjuntos'),
        comandaId,
        nombreArchivo: input.nombreArchivo.trim(),
        urlExterna: validateHttpUrl(input.urlExterna),
        tipo: input.tipo,
        subidoPor: actor.id,
        createdAt: new Date().toISOString(),
      };
      state.adjuntos.push(adj);
      store.write(state);

      return { ...adj, subidoPorNombre: actor.nombre };
    },
  };

  const catalog: CatalogPort = {
    async listRoles(): Promise<RoleInfo[]> {
      const state = store.read();
      requireUser(state);
      return state.roles.slice().sort((a, b) => a.id - b.id);
    },

    async listEmpleados(): Promise<EmpleadoSummary[]> {
      const state = store.read();
      requireAdmin(state);
      return state.empleados.map((e) => mapEmpleadoSummary(state, e));
    },

    async createEmpleado(input: CreateEmpleadoInput): Promise<EmpleadoSummary> {
      const state = store.read();
      requireAdmin(state);
      if (input.password.length < 6) {
        throw new ApiError(400, 'La contraseña debe tener al menos 6 caracteres.', 'BAD_REQUEST');
      }
      const userNorm = input.usuario.trim().toLowerCase();
      if (state.empleados.some((e) => e.usuario.toLowerCase() === userNorm)) {
        throw new ApiError(409, 'Ya existe un empleado con ese usuario.', 'CONFLICT');
      }
      const role = resolveRole(state, input.rolId, input.rolCodigo);
      const emp: StoredEmpleado = {
        id: nextId(state, 'empleados'),
        rolId: role.id,
        nombre: input.nombre.trim(),
        usuario: userNorm,
        passwordHash: demoHash(input.password),
        activo: input.activo !== false,
        createdAt: new Date().toISOString(),
      };
      state.empleados.push(emp);
      store.write(state);
      return mapEmpleadoSummary(state, emp);
    },

    async updateEmpleado(id: number, input: UpdateEmpleadoInput): Promise<EmpleadoSummary> {
      const state = store.read();
      requireAdmin(state);
      const emp = state.empleados.find((e) => e.id === id);
      if (!emp) throw new ApiError(404, 'Empleado no encontrado.', 'NOT_FOUND');

      if (input.nombre !== undefined) emp.nombre = input.nombre.trim();
      if (input.password !== undefined) {
        if (input.password.length < 6) {
          throw new ApiError(400, 'La contraseña debe tener al menos 6 caracteres.', 'BAD_REQUEST');
        }
        emp.passwordHash = demoHash(input.password);
      }
      if (input.rolId !== undefined || input.rolCodigo !== undefined) {
        emp.rolId = resolveRole(state, input.rolId, input.rolCodigo).id;
      }
      if (input.activo !== undefined) emp.activo = input.activo;
      store.write(state);
      return mapEmpleadoSummary(state, emp);
    },

    async listSesiones(limit = 100): Promise<SesionEmpleadoRecord[]> {
      const state = store.read();
      requireAdmin(state);
      const now = new Date().toISOString();
      return state.sesiones
        .slice()
        .sort((a, b) => b.loginAt.localeCompare(a.loginAt) || b.id - a.id)
        .slice(0, Math.max(1, Math.min(500, limit)))
        .map((s) => {
          const emp = state.empleados.find((e) => e.id === s.empleadoId)!;
          const role = state.roles.find((r) => r.id === emp.rolId)!;
          return {
            id: s.id,
            empleadoId: emp.id,
            empleadoNombre: emp.nombre,
            empleadoUsuario: emp.usuario,
            rolNombre: role.nombre,
            rolCodigo: role.codigo,
            loginAt: s.loginAt,
            logoutAt: s.logoutAt,
            expiresAt: s.expiresAt,
            activa: s.logoutAt === null && s.expiresAt > now,
          };
        });
    },

    async listClientes(): Promise<ClienteRecord[]> {
      const state = store.read();
      const user = requireUser(state);
      const includeContact = user.esAdmin || user.puedeCrearComandas;
      return state.clientes
        .slice()
        .sort((a, b) => a.nombre.localeCompare(b.nombre))
        .map((c) => {
          const rec: ClienteRecord = {
            id: c.id,
            nombre: c.nombre,
            createdAt: c.createdAt,
          };
          if (includeContact) {
            rec.documento = c.documento;
            rec.telefono = c.telefono;
            rec.email = c.email;
          }
          return rec;
        });
    },

    async createCliente(input: CreateClienteInput): Promise<ClienteRecord> {
      const state = store.read();
      requireRoles(state, ['administrador', 'atencion_cliente']);
      const cliente: StoredCliente = {
        id: nextId(state, 'clientes'),
        nombre: input.nombre.trim(),
        documento: input.documento ?? null,
        telefono: input.telefono ?? null,
        email: input.email ?? null,
        createdAt: new Date().toISOString(),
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
      requireRoles(state, ['administrador', 'atencion_cliente']);
      const cliente = state.clientes.find((c) => c.id === input.clienteId);
      if (!cliente) throw new ApiError(400, 'El cliente especificado no existe.', 'BAD_REQUEST');
      const proyecto: StoredProyecto = {
        id: nextId(state, 'proyectos'),
        clienteId: input.clienteId,
        nombre: input.nombre.trim(),
        descripcion: input.descripcion ?? null,
        createdAt: new Date().toISOString(),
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
          nombre: m.nombre,
          unidad: m.unidad,
          activo: m.activo,
        };
        if (user.puedeVerCostos) rec.costoUnitarioActual = m.costoUnitarioActual;
        return rec;
      });
    },

    async createMaterial(input: CreateMaterialInput): Promise<MaterialRecord> {
      const state = store.read();
      requireAdmin(state);
      const nameNorm = input.nombre.trim().toLowerCase();
      if (state.materiales.some((m) => m.nombre.toLowerCase() === nameNorm)) {
        throw new ApiError(409, 'Ya existe un material con ese nombre.', 'CONFLICT');
      }
      const mat: StoredMaterial = {
        id: nextId(state, 'materiales'),
        nombre: input.nombre.trim(),
        unidad: input.unidad.trim(),
        costoUnitarioActual: roundUsd(input.costoUnitarioActual),
        activo: input.activo !== false,
      };
      state.materiales.push(mat);
      store.write(state);
      return { ...mat };
    },

    async updateMaterial(id: number, input: UpdateMaterialInput): Promise<MaterialRecord> {
      const state = store.read();
      requireAdmin(state);
      const mat = state.materiales.find((m) => m.id === id);
      if (!mat) throw new ApiError(404, 'Material no encontrado.', 'NOT_FOUND');

      if (input.nombre !== undefined) {
        const nameNorm = input.nombre.trim().toLowerCase();
        if (state.materiales.some((m) => m.id !== id && m.nombre.toLowerCase() === nameNorm)) {
          throw new ApiError(409, 'Ya existe otro material con ese nombre.', 'CONFLICT');
        }
        mat.nombre = input.nombre.trim();
      }
      if (input.unidad !== undefined) mat.unidad = input.unidad.trim();
      if (input.costoUnitarioActual !== undefined) {
        mat.costoUnitarioActual = roundUsd(input.costoUnitarioActual);
      }
      if (input.activo !== undefined) mat.activo = input.activo;
      store.write(state);
      return { ...mat };
    },
  };

  const metrics: MetricsPort = {
    async getProgressMetrics(): Promise<ProgressMetrics> {
      const state = store.read();
      requireAdmin(state);
      const now = new Date().toISOString();

      const porComanda = state.comandas.map((c) => {
        const items = state.comandaItems.filter((i) => i.comandaId === c.id);
        const etapas = state.comandaEtapas.filter((e) => e.comandaId === c.id);
        const etapaIds = new Set(etapas.map((e) => e.id));
        const checks = state.comandaChecklist.filter((ck) => etapaIds.has(ck.etapaId));
        const etapasCompletadas = etapas.filter((e) => e.estado === 'completada').length;
        const checksCompletados = checks.filter((ck) => ck.completado).length;
        const costoMaterialesUsd = roundUsd(
          state.comandaMateriales
            .filter((m) => m.comandaId === c.id)
            .reduce((acc, m) => acc + roundUsd(m.cantidad * m.costoUnitarioSnapshot), 0),
        );
        return {
          id: c.id,
          codigoComanda: c.codigoComanda,
          proyectoNombre: state.proyectos.find((p) => p.id === c.proyectoId)?.nombre ?? '',
          clienteNombre: state.clientes.find((cl) => cl.id === c.clienteId)?.nombre ?? '',
          estadoGeneral: c.estadoGeneral,
          itemsResumen: buildItemsResumen(items),
          progresoPct: computeProgressPct(
            checks.length,
            checksCompletados,
            etapas.length,
            etapasCompletadas,
          ),
          etapasTotal: etapas.length,
          etapasCompletadas,
          checksTotal: checks.length,
          checksCompletados,
          costoMaterialesUsd,
          precioVentaUsd: c.precioVentaUsd,
          updatedAt: c.updatedAt,
        };
      });

      const porEmpleado = state.empleados.map((emp) => {
        const role = state.roles.find((r) => r.id === emp.rolId)!;
        const sesiones = state.sesiones.filter((s) => s.empleadoId === emp.id);
        const ultimoLoginAt = sesiones.reduce<string | null>(
          (max, s) => (!max || s.loginAt > max ? s.loginAt : max),
          null,
        );
        return {
          empleadoId: emp.id,
          nombre: emp.nombre,
          usuario: emp.usuario,
          rolCodigo: role.codigo,
          rolNombre: role.nombre,
          activo: emp.activo,
          checksCompletados: state.comandaChecklist.filter(
            (ck) => ck.completadoPor === emp.id && ck.completado,
          ).length,
          etapasDeSuRol: state.comandaEtapas.filter((e) => e.rolId === emp.rolId).length,
          ultimoLoginAt,
          sesionActiva: sesiones.some((s) => s.logoutAt === null && s.expiresAt > now),
        };
      });

      const porRol = state.roles.map((r) => {
        const etapas = state.comandaEtapas.filter((e) => e.rolId === r.id);
        const etapaIds = new Set(etapas.map((e) => e.id));
        const checks = state.comandaChecklist.filter((ck) => etapaIds.has(ck.etapaId));
        const etapasCompletadas = etapas.filter((e) => e.estado === 'completada').length;
        const checksCompletados = checks.filter((ck) => ck.completado).length;
        return {
          rolCodigo: r.codigo,
          rolNombre: r.nombre,
          etapasTotal: etapas.length,
          etapasCompletadas,
          etapasEnProceso: etapas.filter((e) => e.estado === 'en_proceso').length,
          checksTotal: checks.length,
          checksCompletados,
          progresoPct: computeProgressPct(
            checks.length,
            checksCompletados,
            etapas.length,
            etapasCompletadas,
          ),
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
          comandasEnProceso: porComanda.filter((c) => c.estadoGeneral === 'en_proceso').length,
          comandasCompletadas: porComanda.filter((c) => c.estadoGeneral === 'completada').length,
          comandasEntregadas: porComanda.filter((c) => c.estadoGeneral === 'entregada').length,
          progresoPromedioPct,
          totalEtapas: porComanda.reduce((acc, c) => acc + c.etapasTotal, 0),
          etapasCompletadas: porComanda.reduce((acc, c) => acc + c.etapasCompletadas, 0),
          totalChecks: porComanda.reduce((acc, c) => acc + c.checksTotal, 0),
          checksCompletados: porComanda.reduce((acc, c) => acc + c.checksCompletados, 0),
        },
        porComanda,
        porEmpleado,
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
