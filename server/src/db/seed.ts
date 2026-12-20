import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_DB_PATH, openDatabase, type SqlDatabase } from './database.js';
import { hashPassword } from './password.js';

const NOW = '2026-12-20T15:00:00.000Z';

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

const MATERIAL_IDS = {
  alucobond: '50000000-0000-4000-8000-000000000001',
  acrilico: '50000000-0000-4000-8000-000000000002',
  acero: '50000000-0000-4000-8000-000000000003',
  pvc: '50000000-0000-4000-8000-000000000004',
  faja: '50000000-0000-4000-8000-000000000005',
  bastidor: '50000000-0000-4000-8000-000000000006',
  neonFlex: '50000000-0000-4000-8000-000000000007',
  ledModulo: '50000000-0000-4000-8000-000000000008',
  fuente20A: '50000000-0000-4000-8000-000000000009',
  reflector30W: '50000000-0000-4000-8000-000000000010',
  lonaBanner: '50000000-0000-4000-8000-000000000011',
  vinilSticker: '50000000-0000-4000-8000-000000000012',
  dtfMetro: '50000000-0000-4000-8000-000000000013',
  pendonRollup: '50000000-0000-4000-8000-000000000014',
} as const;

const COMANDA_IDS = {
  cafeFachada: '60000000-0000-4000-8000-000000000001',
  novaPack: '60000000-0000-4000-8000-000000000002',
} as const;

const ROLES_SEED = [
  {
    id: ROLE_IDS.administrador,
    codigo: 'administrador',
    nombre: 'Administrador',
    descripcion: 'Control total del taller, costos, usuarios, proyectos y comandas.',
    es_admin: 1,
    puede_crear_comandas: 1,
    puede_ver_costos: 1,
    orden_flujo: 0,
  },
  {
    id: ROLE_IDS.atencion_cliente,
    codigo: 'atencion_cliente',
    nombre: 'Atención al cliente',
    descripcion: 'Recepción de pedidos, creación de comandas, coordinación y entrega.',
    es_admin: 0,
    puede_crear_comandas: 1,
    puede_ver_costos: 0,
    orden_flujo: 1,
  },
  {
    id: ROLE_IDS.disenador,
    codigo: 'disenador',
    nombre: 'Diseñador',
    descripcion: 'Diseño gráfico, vectorización 1:1 y preparación de artes finales.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
    orden_flujo: 2,
  },
  {
    id: ROLE_IDS.plotter,
    codigo: 'plotter',
    nombre: 'Plotter',
    descripcion: 'Impresión y corte de banners, viniles, stickers y pendones.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
    orden_flujo: 3,
  },
  {
    id: ROLE_IDS.dtf,
    codigo: 'dtf',
    nombre: 'DTF',
    descripcion: 'Impresión textil DTF, curado y estampado por metro.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
    orden_flujo: 4,
  },
  {
    id: ROLE_IDS.fabricador,
    codigo: 'fabricador',
    nombre: 'Fabricador',
    descripcion: 'Corte CNC/láser, herrería, bastidores y fabricación de piezas.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
    orden_flujo: 5,
  },
  {
    id: ROLE_IDS.armador,
    codigo: 'armador',
    nombre: 'Armador',
    descripcion: 'Ensamble de letras corpóreas, fajas 3D, módulos LED y fuentes 12V.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
    orden_flujo: 6,
  },
  {
    id: ROLE_IDS.ayudante_auxiliar,
    codigo: 'ayudante_auxiliar',
    nombre: 'Ayudante auxiliar',
    descripcion: 'Apoyo general de taller, acabados, limpieza, embalaje y logística.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
    orden_flujo: 7,
  },
  {
    id: ROLE_IDS.instalador,
    codigo: 'instalador',
    nombre: 'Instalador',
    descripcion: 'Montaje en sitio, nivelación, conexión eléctrica y entrega final.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
    orden_flujo: 8,
  },
] as const;

const WORKERS_SEED = [
  {
    id: WORKER_IDS.admin,
    nombre: 'Admin Pugblicidad',
    usuario: 'admin',
    email: 'admin@agenciapugblicidad.com',
    plainPassword: 'Admin123!',
    rol_id: ROLE_IDS.administrador,
  },
  {
    id: WORKER_IDS.atencion,
    nombre: 'Valeria Gómez',
    usuario: 'atencion',
    email: 'atencion@agenciapugblicidad.com',
    plainPassword: 'Taller123!',
    rol_id: ROLE_IDS.atencion_cliente,
  },
  {
    id: WORKER_IDS.disenador,
    nombre: 'Camila Rojas',
    usuario: 'disenador',
    email: 'disenador@agenciapugblicidad.com',
    plainPassword: 'Taller123!',
    rol_id: ROLE_IDS.disenador,
  },
  {
    id: WORKER_IDS.plotter,
    nombre: 'Diego Morales',
    usuario: 'plotter',
    email: 'plotter@agenciapugblicidad.com',
    plainPassword: 'Taller123!',
    rol_id: ROLE_IDS.plotter,
  },
  {
    id: WORKER_IDS.dtf,
    nombre: 'Sofía Mendoza',
    usuario: 'dtf',
    email: 'dtf@agenciapugblicidad.com',
    plainPassword: 'Taller123!',
    rol_id: ROLE_IDS.dtf,
  },
  {
    id: WORKER_IDS.fabricador,
    nombre: 'Carlos Herrera',
    usuario: 'fabricador',
    email: 'fabricador@agenciapugblicidad.com',
    plainPassword: 'Taller123!',
    rol_id: ROLE_IDS.fabricador,
  },
  {
    id: WORKER_IDS.armador,
    nombre: 'Miguel Ángel Torres',
    usuario: 'armador',
    email: 'armador@agenciapugblicidad.com',
    plainPassword: 'Taller123!',
    rol_id: ROLE_IDS.armador,
  },
  {
    id: WORKER_IDS.auxiliar,
    nombre: 'Luis Pérez',
    usuario: 'auxiliar',
    email: 'auxiliar@agenciapugblicidad.com',
    plainPassword: 'Taller123!',
    rol_id: ROLE_IDS.ayudante_auxiliar,
  },
  {
    // 9.ª plaza operativa tentativa (pendiente de confirmar rol exacto con el cliente)
    id: WORKER_IDS.auxiliar2,
    nombre: 'Auxiliar 2 (Plaza por confirmar)',
    usuario: 'auxiliar2',
    email: 'auxiliar2@agenciapugblicidad.com',
    plainPassword: 'Taller123!',
    rol_id: ROLE_IDS.ayudante_auxiliar,
  },
  {
    id: WORKER_IDS.instalador,
    nombre: 'Andrés Salazar',
    usuario: 'instalador',
    email: 'instalador@agenciapugblicidad.com',
    plainPassword: 'Taller123!',
    rol_id: ROLE_IDS.instalador,
  },
] as const;

const MATERIALS_SEED = [
  {
    id: MATERIAL_IDS.alucobond,
    codigo: 'MAT-ALUCOBOND',
    nombre: 'Alucobond',
    categoria: 'laminas',
    unidad: 'm2',
    costo_unitario_usd: 48,
  },
  {
    id: MATERIAL_IDS.acrilico,
    codigo: 'MAT-ACRILICO',
    nombre: 'Acrílico 3-5mm',
    categoria: 'laminas',
    unidad: 'm2',
    costo_unitario_usd: 58,
  },
  {
    id: MATERIAL_IDS.acero,
    codigo: 'MAT-ACERO',
    nombre: 'Acero / Espejo',
    categoria: 'laminas',
    unidad: 'm2',
    costo_unitario_usd: 78,
  },
  {
    id: MATERIAL_IDS.pvc,
    codigo: 'MAT-PVC',
    nombre: 'PVC / Base',
    categoria: 'laminas',
    unidad: 'm2',
    costo_unitario_usd: 36,
  },
  {
    id: MATERIAL_IDS.faja,
    codigo: 'MAT-FAJA',
    nombre: 'Faja lineal',
    categoria: 'perfiles',
    unidad: 'm',
    costo_unitario_usd: 14,
  },
  {
    id: MATERIAL_IDS.bastidor,
    codigo: 'MAT-BASTIDOR',
    nombre: 'Bastidor metálico',
    categoria: 'estructura',
    unidad: 'm2',
    costo_unitario_usd: 32,
  },
  {
    id: MATERIAL_IDS.neonFlex,
    codigo: 'MAT-NEON-FLEX',
    nombre: 'Neón Flex 12V',
    categoria: 'iluminacion',
    unidad: 'm',
    costo_unitario_usd: 18,
  },
  {
    id: MATERIAL_IDS.ledModulo,
    codigo: 'MAT-LED-MOD',
    nombre: 'Módulo LED 12V 1.5W',
    categoria: 'electricidad',
    unidad: 'und',
    costo_unitario_usd: 0.65,
  },
  {
    id: MATERIAL_IDS.fuente20A,
    codigo: 'MAT-PSU-20A',
    nombre: 'Fuente 12V 20A',
    categoria: 'electricidad',
    unidad: 'und',
    costo_unitario_usd: 36,
  },
  {
    id: MATERIAL_IDS.reflector30W,
    codigo: 'MAT-REFLECTOR-30W',
    nombre: 'Reflector LED 30W',
    categoria: 'electricidad',
    unidad: 'und',
    costo_unitario_usd: 18,
  },
  {
    id: MATERIAL_IDS.lonaBanner,
    codigo: 'MAT-LONA-13OZ',
    nombre: 'Lona Banner 13oz',
    categoria: 'impresion',
    unidad: 'm2',
    costo_unitario_usd: 12,
  },
  {
    id: MATERIAL_IDS.vinilSticker,
    codigo: 'MAT-VINIL-STICKER',
    nombre: 'Vinil Adhesivo Sticker',
    categoria: 'impresion',
    unidad: 'm2',
    costo_unitario_usd: 16,
  },
  {
    id: MATERIAL_IDS.dtfMetro,
    codigo: 'MAT-DTF-METRO',
    nombre: 'Impresión DTF Textil (metro)',
    categoria: 'textil',
    unidad: 'm',
    costo_unitario_usd: 15,
  },
  {
    id: MATERIAL_IDS.pendonRollup,
    codigo: 'MAT-PENDON-ROLLUP',
    nombre: 'Estructura Pendón Roll-up',
    categoria: 'exhibidores',
    unidad: 'und',
    costo_unitario_usd: 28,
  },
] as const;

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

function roundUsd(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Siembra datos base de Agencia Pugblicidad de forma 100% idempotente.
 * Puede ejecutarse múltiples veces sin duplicar registros ni sobrescribir cambios existentes.
 */
export function seedDatabase(db: SqlDatabase): { seeded: boolean } {
  let totalChanges = 0;

  const runSeed = db.transaction(() => {
    const insertRole = db.prepare(
      `INSERT OR IGNORE INTO roles
        (id, codigo, nombre, descripcion, es_admin, puede_crear_comandas, puede_ver_costos, orden_flujo, creado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const role of ROLES_SEED) {
      totalChanges += insertRole.run(
        role.id,
        role.codigo,
        role.nombre,
        role.descripcion,
        role.es_admin,
        role.puede_crear_comandas,
        role.puede_ver_costos,
        role.orden_flujo,
        NOW,
      ).changes;
    }

    const existsWorker = db.prepare<{ id: string }, [string]>(
      'SELECT id FROM trabajadores WHERE usuario = ?',
    );
    const insertWorker = db.prepare(
      `INSERT OR IGNORE INTO trabajadores
        (id, nombre, usuario, email, password_hash, rol_id, activo, creado_en, actualizado_en)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    );

    for (const worker of WORKERS_SEED) {
      if (existsWorker.get(worker.usuario)) {
        continue;
      }
      totalChanges += insertWorker.run(
        worker.id,
        worker.nombre,
        worker.usuario,
        worker.email,
        hashPassword(worker.plainPassword),
        worker.rol_id,
        NOW,
        NOW,
      ).changes;
    }

    const insertMaterial = db.prepare(
      `INSERT OR IGNORE INTO materiales
        (id, codigo, nombre, categoria, unidad, costo_unitario_usd, activo, actualizado_en)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    );

    for (const mat of MATERIALS_SEED) {
      totalChanges += insertMaterial.run(
        mat.id,
        mat.codigo,
        mat.nombre,
        mat.categoria,
        mat.unidad,
        mat.costo_unitario_usd,
        NOW,
      ).changes;
    }

    const insertClient = db.prepare(
      `INSERT OR IGNORE INTO clientes
        (id, nombre, empresa, telefono, email, notas_internas, creado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );

    totalChanges += insertClient.run(
      CLIENT_IDS.cafeCentral,
      'Café Central C.A.',
      'Grupo Gastronómico Central',
      '+58 412 555 0101',
      'gerencia@cafecentral.example.com',
      'Cliente recurrente. Horario de instalación preferible antes de las 9:00 AM.',
      NOW,
    ).changes;

    totalChanges += insertClient.run(
      CLIENT_IDS.boutiqueNova,
      'Boutique Nova S.A.',
      'Inversiones Nova Retail',
      '+58 414 555 0202',
      'marketing@boutiquenova.example.com',
      'Campaña de apertura de tienda en centro comercial.',
      NOW,
    ).changes;

    const insertProject = db.prepare(
      `INSERT OR IGNORE INTO proyectos
        (id, cliente_id, codigo, nombre, descripcion, estado, fecha_entrega_estimada, creado_por, creado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    totalChanges += insertProject.run(
      PROJECT_IDS.cafeCentral,
      CLIENT_IDS.cafeCentral,
      'PRY-2026-0001',
      'Renovación Fachada Café Central',
      'Revestimiento exterior en Alucobond azul con letras corpóreas iluminadas y marquesina naranja.',
      'en_produccion',
      '2026-12-28T18:00:00.000Z',
      WORKER_IDS.admin,
      NOW,
    ).changes;

    totalChanges += insertProject.run(
      PROJECT_IDS.boutiqueNova,
      CLIENT_IDS.boutiqueNova,
      'PRY-2026-0002',
      'Campaña Inauguración Boutique Nova',
      'Material POP de inauguración: banners, pendones roll-up, stickers troquelados y uniformes DTF.',
      'en_produccion',
      '2026-12-27T18:00:00.000Z',
      WORKER_IDS.atencion,
      NOW,
    ).changes;

    // Snapshots de materiales — CMD-2026-0001 (Fachada ACM + Corpóreos 3D)
    const cafeMaterials = [
      { id: '80000000-0000-4000-8000-000000000001', mat: MATERIALS_SEED[0], qty: 4.8 }, // Alucobond
      { id: '80000000-0000-4000-8000-000000000002', mat: MATERIALS_SEED[1], qty: 1.5 }, // Acrílico 3-5mm
      { id: '80000000-0000-4000-8000-000000000003', mat: MATERIALS_SEED[4], qty: 8.5 }, // Faja lineal
      { id: '80000000-0000-4000-8000-000000000004', mat: MATERIALS_SEED[5], qty: 4.8 }, // Bastidor metálico
      { id: '80000000-0000-4000-8000-000000000005', mat: MATERIALS_SEED[7], qty: 135 }, // Módulo LED 12V 1.5W
      { id: '80000000-0000-4000-8000-000000000006', mat: MATERIALS_SEED[8], qty: 2 },   // Fuente 12V 20A
      { id: '80000000-0000-4000-8000-000000000007', mat: MATERIALS_SEED[9], qty: 3 },   // Reflector LED 30W
    ];

    // Snapshots de materiales — CMD-2026-0002 (Pack Banners + Stickers + DTF)
    const novaMaterials = [
      { id: '80000000-0000-4000-8000-000000000008', mat: MATERIALS_SEED[10], qty: 6 },   // Lona Banner 13oz
      { id: '80000000-0000-4000-8000-000000000009', mat: MATERIALS_SEED[11], qty: 4.5 }, // Vinil Adhesivo Sticker
      { id: '80000000-0000-4000-8000-000000000010', mat: MATERIALS_SEED[12], qty: 8 },   // Impresión DTF Textil
      { id: '80000000-0000-4000-8000-000000000011', mat: MATERIALS_SEED[13], qty: 2 },   // Estructura Pendón Roll-up
    ];

    const cafeCostoDirecto = roundUsd(
      cafeMaterials.reduce((acc, row) => acc + roundUsd(row.qty * row.mat.costo_unitario_usd), 0),
    );
    const cafeMargenPct = 45;
    const cafePrecioVenta = roundUsd(cafeCostoDirecto * (1 + cafeMargenPct / 100));

    const novaCostoDirecto = roundUsd(
      novaMaterials.reduce((acc, row) => acc + roundUsd(row.qty * row.mat.costo_unitario_usd), 0),
    );
    const novaMargenPct = 45;
    const novaPrecioVenta = roundUsd(novaCostoDirecto * (1 + novaMargenPct / 100));

    const insertComanda = db.prepare(
      `INSERT OR IGNORE INTO comandas (
        id, codigo, proyecto_id, cliente_id, titulo, tipo_trabajo, estado, prioridad,
        especificacion_3d_json, resumen_publico, notas_internas,
        costo_directo_usd, margen_pct, precio_venta_usd, progreso_pct,
        fecha_entrega_estimada, creado_por, creado_en, actualizado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    totalChanges += insertComanda.run(
      COMANDA_IDS.cafeFachada,
      'CMD-2026-0001',
      PROJECT_IDS.cafeCentral,
      CLIENT_IDS.cafeCentral,
      'Fachada ACM + Corpóreos 3D — CAFÉ CENTRAL',
      'fachada',
      'en_progreso',
      'alta',
      JSON.stringify(CAFE_CENTRAL_SPEC_3D),
      'Fachada principal en Alucobond azul 4.0 x 1.2 m con letras corpóreas iluminadas en blanco cálido y marquesina frontal.',
      'Validar altura real de acometida eléctrica antes del despacho.',
      cafeCostoDirecto,
      cafeMargenPct,
      cafePrecioVenta,
      Math.round((2 / 6) * 100), // 33
      '2026-12-28T18:00:00.000Z',
      WORKER_IDS.admin,
      NOW,
      NOW,
    ).changes;

    totalChanges += insertComanda.run(
      COMANDA_IDS.novaPack,
      'CMD-2026-0002',
      PROJECT_IDS.boutiqueNova,
      CLIENT_IDS.boutiqueNova,
      'Pack Banners + Stickers + DTF — NOVA',
      'banner',
      'en_progreso',
      'normal',
      null,
      'Paquete promocional de apertura: banners 13oz, stickers vinil troquelado, pendones roll-up y estampados DTF.',
      'Empacar DTF separado en bolsa sellada para evitar humedad.',
      novaCostoDirecto,
      novaMargenPct,
      novaPrecioVenta,
      Math.round((2 / 5) * 100), // 40
      '2026-12-27T18:00:00.000Z',
      WORKER_IDS.atencion,
      NOW,
      NOW,
    ).changes;

    const insertItem = db.prepare(
      `INSERT OR IGNORE INTO comanda_items (
        id, comanda_id, orden, titulo, descripcion, rol_id, trabajador_asignado_id,
        estado, visible_cliente, actualizado_por, completado_en, actualizado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const cafeItems = [
      {
        id: '70000000-0000-4000-8000-000000000001',
        orden: 1,
        titulo: 'Diseño',
        descripcion: 'Vectorización 1:1 de logo y plano técnico de fachada ACM.',
        rol_id: ROLE_IDS.disenador,
        trabajador_asignado_id: WORKER_IDS.disenador,
        estado: 'completado',
        visible_cliente: 1,
        actualizado_por: WORKER_IDS.disenador,
        completado_en: '2026-12-18T16:30:00.000Z',
      },
      {
        id: '70000000-0000-4000-8000-000000000002',
        orden: 2,
        titulo: 'Fabricación',
        descripcion: 'Corte CNC de Alucobond, acrílico frontal y armado de bastidor metálico.',
        rol_id: ROLE_IDS.fabricador,
        trabajador_asignado_id: WORKER_IDS.fabricador,
        estado: 'completado',
        visible_cliente: 1,
        actualizado_por: WORKER_IDS.fabricador,
        completado_en: '2026-12-19T19:00:00.000Z',
      },
      {
        id: '70000000-0000-4000-8000-000000000003',
        orden: 3,
        titulo: 'Armado',
        descripcion: 'Doblado de faja 3D, fijación de módulos LED 12V y cableado de fuentes.',
        rol_id: ROLE_IDS.armador,
        trabajador_asignado_id: WORKER_IDS.armador,
        estado: 'en_progreso',
        visible_cliente: 1,
        actualizado_por: WORKER_IDS.armador,
        completado_en: null,
      },
      {
        id: '70000000-0000-4000-8000-000000000004',
        orden: 4,
        titulo: 'Ayudante auxiliar',
        descripcion: 'Limpieza de frentes acrílicos, sellado final y protección para traslado.',
        rol_id: ROLE_IDS.ayudante_auxiliar,
        trabajador_asignado_id: WORKER_IDS.auxiliar,
        estado: 'pendiente',
        visible_cliente: 1,
        actualizado_por: null,
        completado_en: null,
      },
      {
        id: '70000000-0000-4000-8000-000000000005',
        orden: 5,
        titulo: 'Instalación',
        descripcion: 'Montaje en sitio, nivelación, conexión de reflectores y prueba nocturna.',
        rol_id: ROLE_IDS.instalador,
        trabajador_asignado_id: WORKER_IDS.instalador,
        estado: 'pendiente',
        visible_cliente: 1,
        actualizado_por: null,
        completado_en: null,
      },
      {
        id: '70000000-0000-4000-8000-000000000006',
        orden: 6,
        titulo: 'Atención al cliente',
        descripcion: 'Confirmación de entrega, firma de conformidad y envío de fotos finales.',
        rol_id: ROLE_IDS.atencion_cliente,
        trabajador_asignado_id: WORKER_IDS.atencion,
        estado: 'pendiente',
        visible_cliente: 1,
        actualizado_por: null,
        completado_en: null,
      },
    ];

    for (const item of cafeItems) {
      totalChanges += insertItem.run(
        item.id,
        COMANDA_IDS.cafeFachada,
        item.orden,
        item.titulo,
        item.descripcion,
        item.rol_id,
        item.trabajador_asignado_id,
        item.estado,
        item.visible_cliente,
        item.actualizado_por,
        item.completado_en,
        NOW,
      ).changes;
    }

    const novaItems = [
      {
        id: '70000000-0000-4000-8000-000000000007',
        orden: 1,
        titulo: 'Diseño',
        descripcion: 'Adecuación de artes finales para banner, stickers y planchas DTF.',
        rol_id: ROLE_IDS.disenador,
        trabajador_asignado_id: WORKER_IDS.disenador,
        estado: 'completado',
        visible_cliente: 1,
        actualizado_por: WORKER_IDS.disenador,
        completado_en: '2026-12-18T14:00:00.000Z',
      },
      {
        id: '70000000-0000-4000-8000-000000000008',
        orden: 2,
        titulo: 'Plotter',
        descripcion: 'Impresión de lona banner 13oz y corte de vinil adhesivo sticker.',
        rol_id: ROLE_IDS.plotter,
        trabajador_asignado_id: WORKER_IDS.plotter,
        estado: 'completado',
        visible_cliente: 1,
        actualizado_por: WORKER_IDS.plotter,
        completado_en: '2026-12-19T17:15:00.000Z',
      },
      {
        id: '70000000-0000-4000-8000-000000000009',
        orden: 3,
        titulo: 'DTF',
        descripcion: 'Impresión y curado de 8 metros de DTF textil para franelas de staff.',
        rol_id: ROLE_IDS.dtf,
        trabajador_asignado_id: WORKER_IDS.dtf,
        estado: 'en_progreso',
        visible_cliente: 1,
        actualizado_por: WORKER_IDS.dtf,
        completado_en: null,
      },
      {
        id: '70000000-0000-4000-8000-000000000010',
        orden: 4,
        titulo: 'Ayudante auxiliar',
        descripcion: 'Armado de 2 estructuras pendón roll-up, empaque y etiquetado.',
        rol_id: ROLE_IDS.ayudante_auxiliar,
        trabajador_asignado_id: WORKER_IDS.auxiliar2,
        estado: 'pendiente',
        visible_cliente: 1,
        actualizado_por: null,
        completado_en: null,
      },
      {
        id: '70000000-0000-4000-8000-000000000011',
        orden: 5,
        titulo: 'Atención al cliente',
        descripcion: 'Notificación de pedido listo y coordinación de retiro en tienda.',
        rol_id: ROLE_IDS.atencion_cliente,
        trabajador_asignado_id: WORKER_IDS.atencion,
        estado: 'pendiente',
        visible_cliente: 1,
        actualizado_por: null,
        completado_en: null,
      },
    ];

    for (const item of novaItems) {
      totalChanges += insertItem.run(
        item.id,
        COMANDA_IDS.novaPack,
        item.orden,
        item.titulo,
        item.descripcion,
        item.rol_id,
        item.trabajador_asignado_id,
        item.estado,
        item.visible_cliente,
        item.actualizado_por,
        item.completado_en,
        NOW,
      ).changes;
    }

    const insertComandaMaterial = db.prepare(
      `INSERT OR IGNORE INTO comanda_materiales (
        id, comanda_id, material_id, material_nombre_snapshot, unidad_snapshot,
        cantidad, costo_unitario_snapshot_usd, subtotal_snapshot_usd, creado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    for (const entry of cafeMaterials) {
      const subtotal = roundUsd(entry.qty * entry.mat.costo_unitario_usd);
      totalChanges += insertComandaMaterial.run(
        entry.id,
        COMANDA_IDS.cafeFachada,
        entry.mat.id,
        entry.mat.nombre,
        entry.mat.unidad,
        entry.qty,
        entry.mat.costo_unitario_usd,
        subtotal,
        NOW,
      ).changes;
    }

    for (const entry of novaMaterials) {
      const subtotal = roundUsd(entry.qty * entry.mat.costo_unitario_usd);
      totalChanges += insertComandaMaterial.run(
        entry.id,
        COMANDA_IDS.novaPack,
        entry.mat.id,
        entry.mat.nombre,
        entry.mat.unidad,
        entry.qty,
        entry.mat.costo_unitario_usd,
        subtotal,
        NOW,
      ).changes;
    }

    const insertAdjunto = db.prepare(
      `INSERT OR IGNORE INTO adjuntos (
        id, proyecto_id, comanda_id, nombre, url, proveedor, tipo,
        visible_cliente, subido_por, creado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const adjuntosSeed = [
      {
        id: '90000000-0000-4000-8000-000000000001',
        proyecto_id: PROJECT_IDS.cafeCentral,
        comanda_id: COMANDA_IDS.cafeFachada,
        nombre: 'Render Fachada Café Central (Aprobado)',
        url: 'https://drive.google.com/file/d/1CafeCentralRenderAprobado/view',
        proveedor: 'google_drive',
        tipo: 'referencia',
        visible_cliente: 1,
        subido_por: WORKER_IDS.disenador,
      },
      {
        id: '90000000-0000-4000-8000-000000000002',
        proyecto_id: PROJECT_IDS.cafeCentral,
        comanda_id: COMANDA_IDS.cafeFachada,
        nombre: 'Plano CNC y Despiece ACM Interno',
        url: 'https://drive.google.com/file/d/1CafeCentralPlanoCNC/view',
        proveedor: 'google_drive',
        tipo: 'plano',
        visible_cliente: 0,
        subido_por: WORKER_IDS.disenador,
      },
      {
        id: '90000000-0000-4000-8000-000000000003',
        proyecto_id: PROJECT_IDS.cafeCentral,
        comanda_id: null,
        nombre: 'Foto Levantamiento Sitio Original',
        url: 'https://drive.google.com/file/d/1CafeCentralFotoSitio/view',
        proveedor: 'google_drive',
        tipo: 'foto_sitio',
        visible_cliente: 0,
        subido_por: WORKER_IDS.atencion,
      },
      {
        id: '90000000-0000-4000-8000-000000000004',
        proyecto_id: PROJECT_IDS.boutiqueNova,
        comanda_id: COMANDA_IDS.novaPack,
        nombre: 'Arte Final Pack Inauguración Nova',
        url: 'https://drive.google.com/file/d/1BoutiqueNovaArteFinal/view',
        proveedor: 'google_drive',
        tipo: 'arte',
        visible_cliente: 1,
        subido_por: WORKER_IDS.disenador,
      },
      {
        id: '90000000-0000-4000-8000-000000000005',
        proyecto_id: PROJECT_IDS.boutiqueNova,
        comanda_id: COMANDA_IDS.novaPack,
        nombre: 'Planchas DTF 8m (Archivo de Producción)',
        url: 'https://drive.google.com/file/d/1BoutiqueNovaDTFPlanchas/view',
        proveedor: 'google_drive',
        tipo: 'arte',
        visible_cliente: 0,
        subido_por: WORKER_IDS.dtf,
      },
    ] as const;

    for (const adj of adjuntosSeed) {
      totalChanges += insertAdjunto.run(
        adj.id,
        adj.proyecto_id,
        adj.comanda_id,
        adj.nombre,
        adj.url,
        adj.proveedor,
        adj.tipo,
        adj.visible_cliente,
        adj.subido_por,
        NOW,
      ).changes;
    }

    const insertAuditoria = db.prepare(
      `INSERT OR IGNORE INTO auditoria_comandas (
        id, comanda_id, item_id, actor_trabajador_id, actor_rol_codigo,
        accion, estado_anterior, estado_nuevo, detalle, creado_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const auditoriaSeed = [
      {
        id: 'a0000000-0000-4000-8000-000000000001',
        comanda_id: COMANDA_IDS.cafeFachada,
        item_id: null,
        actor_trabajador_id: WORKER_IDS.admin,
        actor_rol_codigo: 'administrador',
        accion: 'comanda_creada',
        estado_anterior: null,
        estado_nuevo: 'pendiente',
        detalle: 'Comanda creada a partir de cotización 3D de Fachada Café Central.',
        creado_en: '2026-12-18T10:00:00.000Z',
      },
      {
        id: 'a0000000-0000-4000-8000-000000000002',
        comanda_id: COMANDA_IDS.cafeFachada,
        item_id: '70000000-0000-4000-8000-000000000001',
        actor_trabajador_id: WORKER_IDS.disenador,
        actor_rol_codigo: 'disenador',
        accion: 'item_estado_actualizado',
        estado_anterior: 'pendiente',
        estado_nuevo: 'completado',
        detalle: 'Diseño y plano CNC listos para corte.',
        creado_en: '2026-12-18T16:30:00.000Z',
      },
      {
        id: 'a0000000-0000-4000-8000-000000000003',
        comanda_id: COMANDA_IDS.cafeFachada,
        item_id: '70000000-0000-4000-8000-000000000002',
        actor_trabajador_id: WORKER_IDS.fabricador,
        actor_rol_codigo: 'fabricador',
        accion: 'item_estado_actualizado',
        estado_anterior: 'en_progreso',
        estado_nuevo: 'completado',
        detalle: 'Corte CNC y bastidor metálico finalizados.',
        creado_en: '2026-12-19T19:00:00.000Z',
      },
      {
        id: 'a0000000-0000-4000-8000-000000000004',
        comanda_id: COMANDA_IDS.cafeFachada,
        item_id: '70000000-0000-4000-8000-000000000003',
        actor_trabajador_id: WORKER_IDS.armador,
        actor_rol_codigo: 'armador',
        accion: 'item_estado_actualizado',
        estado_anterior: 'pendiente',
        estado_nuevo: 'en_progreso',
        detalle: 'Iniciado montaje de faja 3D y módulos LED 12V.',
        creado_en: '2026-12-20T09:00:00.000Z',
      },
      {
        id: 'a0000000-0000-4000-8000-000000000005',
        comanda_id: COMANDA_IDS.novaPack,
        item_id: null,
        actor_trabajador_id: WORKER_IDS.atencion,
        actor_rol_codigo: 'atencion_cliente',
        accion: 'comanda_creada',
        estado_anterior: null,
        estado_nuevo: 'pendiente',
        detalle: 'Comanda generada para campaña de inauguración Boutique Nova.',
        creado_en: '2026-12-18T11:00:00.000Z',
      },
      {
        id: 'a0000000-0000-4000-8000-000000000006',
        comanda_id: COMANDA_IDS.novaPack,
        item_id: '70000000-0000-4000-8000-000000000008',
        actor_trabajador_id: WORKER_IDS.plotter,
        actor_rol_codigo: 'plotter',
        accion: 'item_estado_actualizado',
        estado_anterior: 'en_progreso',
        estado_nuevo: 'completado',
        detalle: 'Lona banner 13oz y stickers vinil entregados a mesa de empaque.',
        creado_en: '2026-12-19T17:15:00.000Z',
      },
      {
        id: 'a0000000-0000-4000-8000-000000000007',
        comanda_id: COMANDA_IDS.novaPack,
        item_id: '70000000-0000-4000-8000-000000000009',
        actor_trabajador_id: WORKER_IDS.dtf,
        actor_rol_codigo: 'dtf',
        accion: 'item_estado_actualizado',
        estado_anterior: 'pendiente',
        estado_nuevo: 'en_progreso',
        detalle: 'Imprimiendo lote de 8 metros de DTF textil.',
        creado_en: '2026-12-20T10:30:00.000Z',
      },
    ] as const;

    for (const log of auditoriaSeed) {
      totalChanges += insertAuditoria.run(
        log.id,
        log.comanda_id,
        log.item_id,
        log.actor_trabajador_id,
        log.actor_rol_codigo,
        log.accion,
        log.estado_anterior,
        log.estado_nuevo,
        log.detalle,
        log.creado_en,
      ).changes;
    }
  });

  runSeed();

  return { seeded: totalChanges > 0 };
}

function isExecutedDirectly(): boolean {
  if (!process.argv[1]) return false;
  return resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
}

if (isExecutedDirectly()) {
  const dbPath = process.env.DATABASE_PATH?.trim() || DEFAULT_DB_PATH;
  const db = openDatabase(dbPath);
  try {
    const result = seedDatabase(db);
    const tables = [
      'roles',
      'trabajadores',
      'sesiones',
      'clientes',
      'proyectos',
      'materiales',
      'comandas',
      'comanda_items',
      'comanda_materiales',
      'adjuntos',
      'auditoria_comandas',
    ];
    const counts = Object.fromEntries(
      tables.map((table) => {
        const row = db.prepare<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`).get();
        return [table, row?.count ?? 0];
      }),
    );
    console.log(JSON.stringify({ dbPath, seeded: result.seeded, counts }, null, 2));
  } finally {
    db.close();
  }
}
