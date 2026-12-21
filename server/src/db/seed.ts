import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, type SqlDatabase, type SqlValue } from './database.js';
import { hashPassword } from './password.js';

const NOW = '2026-12-20T15:00:00.000Z';

const ROLES_SEED = [
  {
    codigo: 'administrador',
    nombre: 'Admin',
    descripcion: 'Control total del taller, empleados, costos, proyectos y comandas.',
    es_admin: 1,
    puede_crear_comandas: 1,
    puede_ver_costos: 1,
  },
  {
    codigo: 'atencion_cliente',
    nombre: 'Atención al cliente',
    descripcion: 'Recepción de pedidos, registro de comandas, seguimiento y entrega.',
    es_admin: 0,
    puede_crear_comandas: 1,
    puede_ver_costos: 0,
  },
  {
    codigo: 'disenador',
    nombre: 'Diseñador',
    descripcion: 'Diseño gráfico, ajuste de fotografías, vectorización y artes finales.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
  },
  {
    codigo: 'plotter',
    nombre: 'Plotter',
    descripcion: 'Impresión y corte de vinilos, lonas banner, stickers y laminados.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
  },
  {
    codigo: 'corte_laser',
    nombre: 'Corte Láser',
    descripcion: 'Corte y grabado láser de MDF, acrílico y piezas de precisión.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
  },
  {
    codigo: 'dtf',
    nombre: 'DTF',
    descripcion: 'Impresión textil DTF, curado y entrega por metro.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
  },
  {
    codigo: 'fabricador',
    nombre: 'Fabricador',
    descripcion: 'Ranurado de Alucobond, herrería, bastidores metálicos y fajas 3D.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
  },
  {
    codigo: 'armador',
    nombre: 'Armador',
    descripcion: 'Ensamble de cuadros, letras corpóreas, módulos LED 12V y fuentes.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
  },
  {
    codigo: 'ayudante_auxiliar',
    nombre: 'Ayudante auxiliar',
    descripcion: 'Apoyo operativo de taller, acabados, limpieza y embalaje.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
  },
  {
    codigo: 'instalador',
    nombre: 'Instalador',
    descripcion: 'Montaje en sitio, nivelación, conexión eléctrica y entrega final.',
    es_admin: 0,
    puede_crear_comandas: 0,
    puede_ver_costos: 0,
  },
] as const;

const EMPLOYEES_SEED = [
  {
    usuario: 'admin',
    nombre: 'Admin Pugblicidad',
    plainPassword: 'Admin123!',
    rolCodigo: 'administrador',
  },
  {
    usuario: 'atencion',
    nombre: 'Valeria Gómez',
    plainPassword: 'Taller123!',
    rolCodigo: 'atencion_cliente',
  },
  {
    usuario: 'disenador',
    nombre: 'Camila Rojas',
    plainPassword: 'Taller123!',
    rolCodigo: 'disenador',
  },
  {
    usuario: 'plotter',
    nombre: 'Diego Morales',
    plainPassword: 'Taller123!',
    rolCodigo: 'plotter',
  },
  {
    usuario: 'corte_laser',
    nombre: 'Mateo Navarro',
    plainPassword: 'Taller123!',
    rolCodigo: 'corte_laser',
  },
  {
    usuario: 'dtf',
    nombre: 'Sofía Mendoza',
    plainPassword: 'Taller123!',
    rolCodigo: 'dtf',
  },
  {
    usuario: 'fabricador',
    nombre: 'Carlos Herrera',
    plainPassword: 'Taller123!',
    rolCodigo: 'fabricador',
  },
  {
    usuario: 'armador',
    nombre: 'Miguel Ángel Torres',
    plainPassword: 'Taller123!',
    rolCodigo: 'armador',
  },
  {
    usuario: 'auxiliar',
    nombre: 'Luis Pérez',
    plainPassword: 'Taller123!',
    rolCodigo: 'ayudante_auxiliar',
  },
  {
    usuario: 'instalador',
    nombre: 'Andrés Salazar',
    plainPassword: 'Taller123!',
    rolCodigo: 'instalador',
  },
] as const;

const MATERIALS_SEED = [
  { nombre: 'MDF', unidad: 'pliego', costo_unitario_actual: 22.0 },
  { nombre: 'Acrílico', unidad: 'm2', costo_unitario_actual: 58.0 },
  { nombre: 'Vinilo', unidad: 'm2', costo_unitario_actual: 12.0 },
  { nombre: 'Alucobond', unidad: 'm2', costo_unitario_actual: 48.0 },
  { nombre: 'Acero / Espejo', unidad: 'm2', costo_unitario_actual: 78.0 },
  { nombre: 'PVC / Base', unidad: 'm2', costo_unitario_actual: 36.0 },
  { nombre: 'Faja lineal', unidad: 'metro', costo_unitario_actual: 14.0 },
  { nombre: 'Bastidor metálico', unidad: 'm2', costo_unitario_actual: 32.0 },
  { nombre: 'Neón Flex 12V', unidad: 'metro', costo_unitario_actual: 18.0 },
  { nombre: 'Módulo LED 12V', unidad: 'unidad', costo_unitario_actual: 0.65 },
  { nombre: 'Fuente 12V 20A', unidad: 'unidad', costo_unitario_actual: 36.0 },
  { nombre: 'Reflector LED 30W', unidad: 'unidad', costo_unitario_actual: 18.0 },
  { nombre: 'Lona Banner', unidad: 'm2', costo_unitario_actual: 9.5 },
  { nombre: 'Impresión DTF', unidad: 'metro', costo_unitario_actual: 11.0 },
] as const;

/** Modelos 3D (SignSpec parcial; se completa con valores por defecto al hidratar) por comanda semilla. */
const SEED_SPECS_3D: Record<string, Record<string, unknown>> = {
  'PUG-9X4K2M': {
    jobType: 'cajaluz',
    text: 'CUADRO MDF',
    widthCm: 60,
    heightCm: 50,
    depthCm: 4,
    floorCm: 120,
    frontMaterial: 'acrilico',
    frontColor: '#C8A27A',
    sideColor: '#8B6B43',
    hasMarquee: false,
    led: { mode: 'none' },
    floodlights: { enabled: false },
    includeInstall: false,
  },
  'PUG-5D8V3K': {
    jobType: 'cajaluz',
    text: 'ACRILICO',
    widthCm: 50,
    heightCm: 60,
    depthCm: 3,
    floorCm: 120,
    frontMaterial: 'acrilico',
    frontColor: '#E0F2FE',
    sideColor: '#94A3B8',
    hasMarquee: false,
    led: { mode: 'none' },
    floodlights: { enabled: false },
    includeInstall: false,
  },
  'PUG-3M6T9H': {
    jobType: 'fachada',
    text: 'NOVA',
    widthCm: 300,
    heightCm: 150,
    depthCm: 6,
    floorCm: 220,
    acmColor: '#111827',
    hasMarquee: false,
    frontMaterial: 'alucobond',
    frontColor: '#F8AE10',
    sideColor: '#27272A',
    led: { mode: 'front' },
    floodlights: { enabled: false },
  },
  'PUG-8W2C4P': {
    jobType: 'neon',
    text: 'SONRISA',
    widthCm: 140,
    heightCm: 50,
    depthCm: 3,
    floorCm: 150,
    frontMaterial: 'acrilico',
    frontColor: '#FFFFFF',
    sideColor: '#27272A',
    hasMarquee: false,
    floodlights: { enabled: false },
  },
};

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
 * Siembra el catálogo base y datos demo del ERD oficial (12 tablas) de forma 100% idempotente.
 */
export async function seedDatabase(db: SqlDatabase): Promise<{ seeded: boolean }> {
  let totalChanges = 0;

  await db.transaction(async (tx) => {
    const stmt = <TRow = Record<string, unknown>, _TParams = SqlValue[]>(sql: string) => ({
      run: (...args: SqlValue[]) => tx.run(sql, args),
      get: (...args: SqlValue[]) => tx.get<TRow>(sql, args),
    });
    // 1. Roles (10: Admin + 9 operativos incluyendo Corte Láser)
    const insertRole = stmt(
      `INSERT OR IGNORE INTO roles
        (codigo, nombre, descripcion, es_admin, puede_crear_comandas, puede_ver_costos)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const getRoleByCodigo = stmt<{ id: number }, [string]>(
      'SELECT id FROM roles WHERE codigo = ?',
    );

    const roleIds = new Map<string, number>();
    for (const role of ROLES_SEED) {
      totalChanges += (await insertRole.run(
        role.codigo,
        role.nombre,
        role.descripcion,
        role.es_admin,
        role.puede_crear_comandas,
        role.puede_ver_costos,
      )).changes;
      const row = await getRoleByCodigo.get(role.codigo);
      if (!row) throw new Error(`No se pudo resolver rol "${role.codigo}"`);
      roleIds.set(role.codigo, Number(row.id));
    }

    // 2. Empleados (10)
    const getEmpleadoByUsuario = stmt<{ id: number }, [string]>(
      'SELECT id FROM empleados WHERE usuario = ?',
    );
    const insertEmpleado = stmt(
      `INSERT OR IGNORE INTO empleados
        (rol_id, nombre, usuario, password_hash, activo, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
    );

    const empleadoIds = new Map<string, number>();
    for (const emp of EMPLOYEES_SEED) {
      const existing = await getEmpleadoByUsuario.get(emp.usuario);
      if (existing) {
        empleadoIds.set(emp.usuario, Number(existing.id));
        continue;
      }
      const rolId = roleIds.get(emp.rolCodigo)!;
      const res = await insertEmpleado.run(
        rolId,
        emp.nombre,
        emp.usuario,
        hashPassword(emp.plainPassword),
        NOW,
      );
      totalChanges += res.changes;
      const row = await getEmpleadoByUsuario.get(emp.usuario);
      if (!row) throw new Error(`No se pudo resolver empleado "${emp.usuario}"`);
      empleadoIds.set(emp.usuario, Number(row.id));
    }

    // 3. Materiales (14)
    const insertMaterial = stmt(
      `INSERT OR IGNORE INTO materiales
        (nombre, unidad, costo_unitario_actual, activo)
       VALUES (?, ?, ?, 1)`,
    );
    const getMaterialByNombre = stmt<{ id: number; costo_unitario_actual: number }, [string]>(
      'SELECT id, costo_unitario_actual FROM materiales WHERE nombre = ?',
    );

    const materialInfo = new Map<string, { id: number; costo: number }>();
    for (const mat of MATERIALS_SEED) {
      totalChanges += (await insertMaterial.run(mat.nombre, mat.unidad, mat.costo_unitario_actual)).changes;
      const row = await getMaterialByNombre.get(mat.nombre);
      if (!row) throw new Error(`No se pudo resolver material "${mat.nombre}"`);
      materialInfo.set(mat.nombre, { id: Number(row.id), costo: Number(row.costo_unitario_actual) });
    }

    // 4. Clientes (2)
    const findCliente = stmt<{ id: number }, [string, string]>(
      'SELECT id FROM clientes WHERE nombre = ? AND documento = ?',
    );
    const insertCliente = stmt(
      `INSERT INTO clientes (nombre, documento, telefono, email, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    );

    const ensureCliente = async (
      nombre: string,
      documento: string,
      telefono: string,
      email: string,
    ): Promise<number> => {
      const existing = await findCliente.get(nombre, documento);
      if (existing) return Number(existing.id);
      const res = await insertCliente.run(nombre, documento, telefono, email, NOW);
      totalChanges += res.changes;
      return Number(res.lastInsertRowid);
    };

    const yeidibethId = await ensureCliente(
      'Yeidibeth Esperanza',
      '28.110.147',
      '+58 412 555 0147',
      'yeidibeth@ejemplo.com',
    );
    const cafeCentralId = await ensureCliente(
      'Café Central C.A.',
      'J-40123456-0',
      '+58 414 555 0199',
      'gerencia@cafecentral.com',
    );

    // 5. Proyectos (2)
    const findProyecto = stmt<{ id: number }, [number, string]>(
      'SELECT id FROM proyectos WHERE cliente_id = ? AND nombre = ?',
    );
    const insertProyecto = stmt(
      `INSERT INTO proyectos (cliente_id, nombre, descripcion, created_at)
       VALUES (?, ?, ?, ?)`,
    );

    const ensureProyecto = async (clienteId: number, nombre: string, descripcion: string): Promise<number> => {
      const existing = await findProyecto.get(clienteId, nombre);
      if (existing) return Number(existing.id);
      const res = await insertProyecto.run(clienteId, nombre, descripcion, NOW);
      totalChanges += res.changes;
      return Number(res.lastInsertRowid);
    };

    const proyectoCuadrosId = await ensureProyecto(
      yeidibethId,
      'Cuadros Decorativos en MDF',
      'Producción de cuadros fotográficos en MDF cortados en láser con laminado mate en vinilo.',
    );
    const proyectoFachadaId = await ensureProyecto(
      cafeCentralId,
      'Fachada ACM + Corpóreos 3D',
      'Revestimiento exterior en Alucobond azul con letras corpóreas iluminadas, marquesina y reflectores.',
    );

    // Helpers de inserción para comandas y sus hijos
    const findComanda = stmt<{ id: number }, [string]>(
      'SELECT id FROM comandas WHERE codigo_comanda = ?',
    );
    const insertComanda = stmt(
      `INSERT INTO comandas (
        codigo_comanda, proyecto_id, cliente_id, estado_general, notas_internas,
        especificacion_3d_json, margen_pct, precio_venta_usd, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertItem = stmt(
      `INSERT INTO comanda_items (comanda_id, producto, medida, cantidad, especificaciones)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const insertEtapa = stmt(
      `INSERT INTO comanda_etapas
        (comanda_id, rol_id, nombre_etapa, orden, estado, iniciada_at, completada_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertChecklist = stmt(
      `INSERT INTO comanda_checklist
        (etapa_id, descripcion, completado, completado_por, completado_at)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const insertComandaMaterial = stmt(
      `INSERT INTO comanda_materiales
        (comanda_id, material_id, cantidad, costo_unitario_snapshot)
       VALUES (?, ?, ?, ?)`,
    );
    const insertAdjunto = stmt(
      `INSERT INTO adjuntos
        (comanda_id, nombre_archivo, url_externa, tipo, subido_por, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );

    const calcPrecioVenta = (
      items: ReadonlyArray<{ nombre: string; cantidad: number }>,
      margenPct: number,
    ): { costoDirecto: number; precioVenta: number } => {
      const costoDirecto = roundUsd(
        items.reduce((sum, item) => {
          const mat = materialInfo.get(item.nombre)!;
          return sum + roundUsd(item.cantidad * mat.costo);
        }, 0),
      );
      return {
        costoDirecto,
        precioVenta: roundUsd(costoDirecto * (1 + margenPct / 100)),
      };
    };

    // 6A. Comanda PUG-9X4K2M — Yeidibeth Esperanza (Cuadros Decorativos en MDF)
    if (!await findComanda.get('PUG-9X4K2M')) {
      const mats1 = [
        { nombre: 'MDF', cantidad: 2 },
        { nombre: 'Vinilo', cantidad: 1.5 },
      ] as const;
      const margen1 = 45;
      const { precioVenta: precioVenta1 } = calcPrecioVenta(mats1, margen1);

      const cmd1Res = await insertComanda.run(
        'PUG-9X4K2M',
        proyectoCuadrosId,
        yeidibethId,
        'en_proceso',
        'Verificar orientación vertical del cuadro 50x60 antes del laminado. Anticipo 50% confirmado.',
        null,
        margen1,
        precioVenta1,
        '2026-12-18T14:00:00.000Z',
        NOW,
      );
      totalChanges += cmd1Res.changes;
      const cmd1Id = Number(cmd1Res.lastInsertRowid);

      // Items
      totalChanges += (await insertItem.run(
        cmd1Id,
        'Cuadro de fotografía en MDF',
        '30x30 cm',
        2,
        'Corte láser + laminado mate en vinilo',
      )).changes;
      totalChanges += (await insertItem.run(
        cmd1Id,
        'Cuadro de fotografía en MDF',
        '50x60 cm',
        1,
        'Marco biselado con gancho trasero',
      )).changes;

      // Etapas + Checklist
      const e1Res = await insertEtapa.run(
        cmd1Id,
        roleIds.get('disenador')!,
        'Diseño',
        1,
        'completada',
        '2026-12-18T15:00:00.000Z',
        '2026-12-18T17:30:00.000Z',
      );
      totalChanges += e1Res.changes;
      const e1Id = Number(e1Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        e1Id,
        'Ajustar resolución de fotografías y márgenes de sangrado',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-18T16:45:00.000Z',
      )).changes;
      totalChanges += (await insertChecklist.run(
        e1Id,
        'Exportar vectores de corte para MDF 30x30 y 50x60',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-18T17:30:00.000Z',
      )).changes;

      const e2Res = await insertEtapa.run(
        cmd1Id,
        roleIds.get('plotter')!,
        'Plotter impresión',
        2,
        'en_proceso',
        '2026-12-19T09:30:00.000Z',
        null,
      );
      totalChanges += e2Res.changes;
      const e2Id = Number(e2Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        e2Id,
        'Imprimir vinilos fotográficos en alta definición',
        1,
        empleadoIds.get('plotter')!,
        '2026-12-19T12:10:00.000Z',
      )).changes;
      totalChanges += (await insertChecklist.run(
        e2Id,
        'Laminar en frío y perfilar bordes',
        0,
        null,
        null,
      )).changes;

      const e3Res = await insertEtapa.run(
        cmd1Id,
        roleIds.get('corte_laser')!,
        'Corte láser',
        3,
        'pendiente',
        null,
        null,
      );
      totalChanges += e3Res.changes;
      const e3Id = Number(e3Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        e3Id,
        'Cortar 2 bases MDF 30x30 y 1 base MDF 50x60',
        0,
        null,
        null,
      )).changes;
      totalChanges += (await insertChecklist.run(
        e3Id,
        'Lijar cantos y verificar escuadra',
        0,
        null,
        null,
      )).changes;

      const e4Res = await insertEtapa.run(
        cmd1Id,
        roleIds.get('armador')!,
        'Armado',
        4,
        'pendiente',
        null,
        null,
      );
      totalChanges += e4Res.changes;
      const e4Id = Number(e4Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        e4Id,
        'Aplicar vinilos laminados sobre MDF sin burbujas',
        0,
        null,
        null,
      )).changes;
      totalChanges += (await insertChecklist.run(
        e4Id,
        'Instalar colgadores y embalar para entrega',
        0,
        null,
        null,
      )).changes;

      // Materiales (snapshot histórico)
      for (const m of mats1) {
        const info = materialInfo.get(m.nombre)!;
        totalChanges += (await insertComandaMaterial.run(cmd1Id, info.id, m.cantidad, info.costo)).changes;
      }

      // Adjuntos
      totalChanges += (await insertAdjunto.run(
        cmd1Id,
        'Artes_Cuadros_MDF_Final.pdf',
        'https://drive.google.com/drive/folders/demo-cmd-0001-diseno',
        'diseno',
        empleadoIds.get('disenador')!,
        NOW,
      )).changes;
      totalChanges += (await insertAdjunto.run(
        cmd1Id,
        'Referencia_Fotos_Cliente.jpg',
        'https://drive.google.com/file/d/demo-cmd-0001-ref/view',
        'referencia',
        empleadoIds.get('atencion')!,
        NOW,
      )).changes;
      totalChanges += (await insertAdjunto.run(
        cmd1Id,
        'Comprobante_Anticipo_50pct.pdf',
        'https://drive.google.com/file/d/demo-cmd-0001-pago/view',
        'comprobante',
        empleadoIds.get('atencion')!,
        NOW,
      )).changes;
    }

    // 6B. Comanda PUG-7R3N8V — Café Central C.A. (Fachada ACM + Corpóreos 3D)
    if (!await findComanda.get('PUG-7R3N8V')) {
      const mats2 = [
        { nombre: 'Alucobond', cantidad: 6.6 },
        { nombre: 'Acrílico', cantidad: 1.68 },
        { nombre: 'Bastidor metálico', cantidad: 5.88 },
        { nombre: 'Módulo LED 12V', cantidad: 182 },
        { nombre: 'Fuente 12V 20A', cantidad: 2 },
        { nombre: 'Reflector LED 30W', cantidad: 4 },
      ] as const;
      const margen2 = 45;
      const { precioVenta: precioVenta2 } = calcPrecioVenta(mats2, margen2);

      const cmd2Res = await insertComanda.run(
        'PUG-7R3N8V',
        proyectoFachadaId,
        cafeCentralId,
        'en_proceso',
        'Validar altura real de acometida eléctrica antes del despacho. Instalación preferiblemente antes de las 9:00 AM.',
        JSON.stringify(CAFE_CENTRAL_SPEC_3D),
        margen2,
        precioVenta2,
        '2026-12-17T10:00:00.000Z',
        NOW,
      );
      totalChanges += cmd2Res.changes;
      const cmd2Id = Number(cmd2Res.lastInsertRowid);

      // Items
      totalChanges += (await insertItem.run(
        cmd2Id,
        'Fachada Alucobond + Corpóreos 3D',
        '400x120 cm (faja 7 cm)',
        1,
        'Alero 45 cm, LED cálido frontal + halo, 4 reflectores 30W',
      )).changes;

      // Etapas + Checklist
      const f1Res = await insertEtapa.run(
        cmd2Id,
        roleIds.get('disenador')!,
        'Diseño',
        1,
        'completada',
        '2026-12-17T11:00:00.000Z',
        '2026-12-18T12:00:00.000Z',
      );
      totalChanges += f1Res.changes;
      const f1Id = Number(f1Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        f1Id,
        'Vectorización 1:1 de logo CAFE CENTRAL y plano técnico ACM',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-17T16:00:00.000Z',
      )).changes;
      totalChanges += (await insertChecklist.run(
        f1Id,
        'Aprobación de render 3D nocturno con el cliente',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-18T12:00:00.000Z',
      )).changes;

      const f2Res = await insertEtapa.run(
        cmd2Id,
        roleIds.get('fabricador')!,
        'Fabricación',
        2,
        'en_proceso',
        '2026-12-19T08:30:00.000Z',
        null,
      );
      totalChanges += f2Res.changes;
      const f2Id = Number(f2Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        f2Id,
        'Ranurado y plegado de paneles Alucobond',
        1,
        empleadoIds.get('fabricador')!,
        '2026-12-19T14:40:00.000Z',
      )).changes;
      totalChanges += (await insertChecklist.run(
        f2Id,
        'Armado de bastidor metálico y fajas 3D',
        0,
        null,
        null,
      )).changes;

      const f3Res = await insertEtapa.run(
        cmd2Id,
        roleIds.get('armador')!,
        'Armado',
        3,
        'pendiente',
        null,
        null,
      );
      totalChanges += f3Res.changes;
      const f3Id = Number(f3Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        f3Id,
        'Distribución de módulos LED 12V y fuentes',
        0,
        null,
        null,
      )).changes;
      totalChanges += (await insertChecklist.run(
        f3Id,
        'Prueba de encendido nocturno',
        0,
        null,
        null,
      )).changes;

      const f4Res = await insertEtapa.run(
        cmd2Id,
        roleIds.get('instalador')!,
        'Instalación',
        4,
        'pendiente',
        null,
        null,
      );
      totalChanges += f4Res.changes;
      const f4Id = Number(f4Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        f4Id,
        'Fijación con escuadras y nivelación en sitio',
        0,
        null,
        null,
      )).changes;
      totalChanges += (await insertChecklist.run(
        f4Id,
        'Entrega y fotos finales',
        0,
        null,
        null,
      )).changes;

      // Materiales (snapshot histórico)
      for (const m of mats2) {
        const info = materialInfo.get(m.nombre)!;
        totalChanges += (await insertComandaMaterial.run(cmd2Id, info.id, m.cantidad, info.costo)).changes;
      }

      // Adjuntos
      totalChanges += (await insertAdjunto.run(
        cmd2Id,
        'Plano_Fachada_Cafe_Central.pdf',
        'https://drive.google.com/file/d/demo-cmd-0002-plano/view',
        'diseno',
        empleadoIds.get('disenador')!,
        NOW,
      )).changes;
      totalChanges += (await insertAdjunto.run(
        cmd2Id,
        'Foto_Fachada_Actual.jpg',
        'https://drive.google.com/file/d/demo-cmd-0002-foto/view',
        'referencia',
        empleadoIds.get('atencion')!,
        NOW,
      )).changes;
      totalChanges += (await insertAdjunto.run(
        cmd2Id,
        'Comprobante_Anticipo_Cafe.pdf',
        'https://drive.google.com/file/d/demo-cmd-0002-pago/view',
        'comprobante',
        empleadoIds.get('atencion')!,
        NOW,
      )).changes;
    }

    // 6C. Comanda PUG-5D8V3K — Darwin Villasmil (Cuadro de fotografía en acrílico)
    if (!await findComanda.get('PUG-5D8V3K')) {
      const darwinId = await ensureCliente(
        'Darwin Villasmil',
        '13.000.938',
        '+58 412 555 0938',
        'darwin.villasmil@ejemplo.com',
      );
      const proyectoDarwinId = await ensureProyecto(
        darwinId,
        'Cuadros Fotográficos en Acrílico',
        'Cuadros fotográficos en acrílico cristal con vinilo HD, corte láser de precisión y armado.',
      );

      const mats3 = [
        { nombre: 'Acrílico', cantidad: 1.5 },
        { nombre: 'Vinilo', cantidad: 1.5 },
      ] as const;
      const margen3 = 45;
      const { precioVenta: precioVenta3 } = calcPrecioVenta(mats3, margen3);

      const cmd3Res = await insertComanda.run(
        'PUG-5D8V3K',
        proyectoDarwinId,
        darwinId,
        'en_proceso',
        'Retirar film protector del acrílico justo antes del montaje final para evitar rayas.',
        null,
        margen3,
        precioVenta3,
        '2026-12-19T10:30:00.000Z',
        NOW,
      );
      totalChanges += cmd3Res.changes;
      const cmd3Id = Number(cmd3Res.lastInsertRowid);

      totalChanges += (await insertItem.run(
        cmd3Id,
        'Cuadro de fotografía en acrílico',
        '30x30 cm',
        2,
        'Acrílico cristal con corte láser e impresión en vinilo HD',
      )).changes;
      totalChanges += (await insertItem.run(
        cmd3Id,
        'Cuadro de fotografía en acrílico',
        '50x60 cm',
        1,
        'Acabado brillante con separadores listos para colgar',
      )).changes;

      const d1Res = await insertEtapa.run(
        cmd3Id,
        roleIds.get('disenador')!,
        'Diseño',
        1,
        'completada',
        '2026-12-19T11:00:00.000Z',
        '2026-12-19T13:15:00.000Z',
      );
      totalChanges += d1Res.changes;
      const d1Id = Number(d1Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        d1Id,
        'Ajuste de color y encuadre de fotografías para acrílico',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-19T12:30:00.000Z',
      )).changes;
      totalChanges += (await insertChecklist.run(
        d1Id,
        'Exportar vectores de corte láser 30x30 y 50x60',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-19T13:15:00.000Z',
      )).changes;

      const d2Res = await insertEtapa.run(
        cmd3Id,
        roleIds.get('plotter')!,
        'Plotter impresión',
        2,
        'pendiente',
        null,
        null,
      );
      totalChanges += d2Res.changes;
      const d2Id = Number(d2Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        d2Id,
        'Imprimir vinilos fotográficos HD para 2× 30x30 y 1× 50x60',
        0,
        null,
        null,
      )).changes;
      totalChanges += (await insertChecklist.run(
        d2Id,
        'Laminar y revisar ausencia de defectos de tinta',
        0,
        null,
        null,
      )).changes;

      const d3Res = await insertEtapa.run(
        cmd3Id,
        roleIds.get('corte_laser')!,
        'Corte láser',
        3,
        'pendiente',
        null,
        null,
      );
      totalChanges += d3Res.changes;
      const d3Id = Number(d3Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        d3Id,
        'Cortar 2 placas de acrílico 30x30 y 1 placa 50x60',
        0,
        null,
        null,
      )).changes;
      totalChanges += (await insertChecklist.run(
        d3Id,
        'Pulir cantos y perforar fijaciones',
        0,
        null,
        null,
      )).changes;

      const d4Res = await insertEtapa.run(
        cmd3Id,
        roleIds.get('armador')!,
        'Armado',
        4,
        'pendiente',
        null,
        null,
      );
      totalChanges += d4Res.changes;
      const d4Id = Number(d4Res.lastInsertRowid);
      totalChanges += (await insertChecklist.run(
        d4Id,
        'Montar vinilo sobre acrílico sin burbujas',
        0,
        null,
        null,
      )).changes;
      totalChanges += (await insertChecklist.run(
        d4Id,
        'Control final, protección de caras y embalaje',
        0,
        null,
        null,
      )).changes;

      for (const m of mats3) {
        const info = materialInfo.get(m.nombre)!;
        totalChanges += (await insertComandaMaterial.run(cmd3Id, info.id, m.cantidad, info.costo)).changes;
      }

      totalChanges += (await insertAdjunto.run(
        cmd3Id,
        'Artes_Cuadros_Acrilico_Darwin.pdf',
        'https://drive.google.com/drive/folders/demo-cmd-0003-diseno',
        'diseno',
        empleadoIds.get('disenador')!,
        NOW,
      )).changes;
      totalChanges += (await insertAdjunto.run(
        cmd3Id,
        'Referencias_Fotos_Darwin.jpg',
        'https://drive.google.com/file/d/demo-cmd-0003-ref/view',
        'referencia',
        empleadoIds.get('atencion')!,
        NOW,
      )).changes;
      totalChanges += (await insertAdjunto.run(
        cmd3Id,
        'Comprobante_Anticipo_Darwin.pdf',
        'https://drive.google.com/file/d/demo-cmd-0003-pago/view',
        'comprobante',
        empleadoIds.get('atencion')!,
        NOW,
      )).changes;
    }

    // 6D. Comanda PUG-3M6T9H — Boutique Nova S.A. (Pack DTF + Banners + Stickers)
    if (!await findComanda.get('PUG-3M6T9H')) {
      const novaId = await ensureCliente(
        'Boutique Nova S.A.',
        'J-50234891-2',
        '+58 414 555 0891',
        'compras@boutiquenova.com',
      );
      const proyectoNovaId = await ensureProyecto(
        novaId,
        'Campaña Inauguración Nova',
        'Material promocional de lanzamiento: impresión DTF textil, lonas banner y stickers troquelados.',
      );

      const mats4 = [
        { nombre: 'Impresión DTF', cantidad: 6 },
        { nombre: 'Lona Banner', cantidad: 4.5 },
        { nombre: 'Vinilo', cantidad: 2 },
      ] as const;
      const margen4 = 45;
      const { precioVenta: precioVenta4 } = calcPrecioVenta(mats4, margen4);

      const cmd4Res = await insertComanda.run(
        'PUG-3M6T9H',
        proyectoNovaId,
        novaId,
        'en_proceso',
        'Cliente necesita las franelas DTF listas primero para evento del viernes.',
        null,
        margen4,
        precioVenta4,
        '2026-12-18T09:00:00.000Z',
        NOW,
      );
      totalChanges += cmd4Res.changes;
      const cmd4Id = Number(cmd4Res.lastInsertRowid);

      totalChanges += (await insertItem.run(
        cmd4Id,
        'Impresión DTF Textil',
        '6 metros lineales',
        1,
        'Listo para planchar en franelas negras de uniforme',
      )).changes;
      totalChanges += (await insertItem.run(
        cmd4Id,
        'Banner exterior en lona 13oz',
        '150x300 cm',
        1,
        'Dobladillo perimetral y ojales metálicos cada 50 cm',
      )).changes;
      totalChanges += (await insertItem.run(
        cmd4Id,
        'Stickers troquelados circulares',
        '5x5 cm',
        200,
        'Vinilo adhesivo laminado brillante para empaques',
      )).changes;

      const n1Res = await insertEtapa.run(
        cmd4Id,
        roleIds.get('disenador')!,
        'Diseño',
        1,
        'completada',
        '2026-12-18T10:00:00.000Z',
        '2026-12-18T13:00:00.000Z',
      );
      const n1Id = Number(n1Res.lastInsertRowid);
      totalChanges += n1Res.changes;
      totalChanges += (await insertChecklist.run(
        n1Id,
        'Montar mesa de impresión DTF de 6 metros',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-18T11:30:00.000Z',
      )).changes;
      totalChanges += (await insertChecklist.run(
        n1Id,
        'Aprobar arte final de banner y troquel de stickers',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-18T13:00:00.000Z',
      )).changes;

      const n2Res = await insertEtapa.run(
        cmd4Id,
        roleIds.get('dtf')!,
        'Impresión DTF',
        2,
        'en_proceso',
        '2026-12-19T09:00:00.000Z',
        null,
      );
      const n2Id = Number(n2Res.lastInsertRowid);
      totalChanges += n2Res.changes;
      totalChanges += (await insertChecklist.run(
        n2Id,
        'Imprimir rollo DTF de 6 m con cama blanca',
        1,
        empleadoIds.get('dtf')!,
        '2026-12-19T11:20:00.000Z',
      )).changes;
      totalChanges += (await insertChecklist.run(
        n2Id,
        'Aplicar polvo poliamida y curar en horno',
        0,
        null,
        null,
      )).changes;

      const n3Res = await insertEtapa.run(
        cmd4Id,
        roleIds.get('plotter')!,
        'Plotter impresión',
        3,
        'pendiente',
        null,
        null,
      );
      const n3Id = Number(n3Res.lastInsertRowid);
      totalChanges += n3Res.changes;
      totalChanges += (await insertChecklist.run(
        n3Id,
        'Imprimir banner 150x300 cm en lona 13oz',
        0,
        null,
        null,
      )).changes;
      totalChanges += (await insertChecklist.run(
        n3Id,
        'Imprimir y troquelar 200 stickers circulares',
        0,
        null,
        null,
      )).changes;

      const n4Res = await insertEtapa.run(
        cmd4Id,
        roleIds.get('ayudante_auxiliar')!,
        'Acabado y embalaje',
        4,
        'pendiente',
        null,
        null,
      );
      const n4Id = Number(n4Res.lastInsertRowid);
      totalChanges += n4Res.changes;
      totalChanges += (await insertChecklist.run(
        n4Id,
        'Colocar ojales metálicos al banner y depilar stickers',
        0,
        null,
        null,
      )).changes;
      totalChanges += (await insertChecklist.run(
        n4Id,
        'Empacar rollo DTF, banner y stickers por separado',
        0,
        null,
        null,
      )).changes;

      for (const m of mats4) {
        const info = materialInfo.get(m.nombre)!;
        totalChanges += (await insertComandaMaterial.run(cmd4Id, info.id, m.cantidad, info.costo)).changes;
      }

      totalChanges += (await insertAdjunto.run(
        cmd4Id,
        'Mesa_DTF_y_Banner_Nova.pdf',
        'https://drive.google.com/drive/folders/demo-cmd-0004-diseno',
        'diseno',
        empleadoIds.get('disenador')!,
        NOW,
      )).changes;
    }

    // 6E. Comanda PUG-8W2C4P — Clínica Dental Sonrisa (Neón Flex + Pendones Roll-up — completada 100%)
    if (!await findComanda.get('PUG-8W2C4P')) {
      const clinicaId = await ensureCliente(
        'Clínica Dental Sonrisa',
        'J-41987654-1',
        '+58 412 555 0654',
        'contacto@clinicasonrisa.com',
      );
      const proyectoClinicaId = await ensureProyecto(
        clinicaId,
        'Señalización Recepción Sonrisa',
        'Letrero luminoso Neón Flex para recepción y pendones informativos para sala de espera.',
      );

      const mats5 = [
        { nombre: 'Neón Flex 12V', cantidad: 8 },
        { nombre: 'Acrílico', cantidad: 0.7 },
        { nombre: 'Fuente 12V 20A', cantidad: 1 },
        { nombre: 'Lona Banner', cantidad: 3.2 },
      ] as const;
      const margen5 = 45;
      const { precioVenta: precioVenta5 } = calcPrecioVenta(mats5, margen5);

      const cmd5Res = await insertComanda.run(
        'PUG-8W2C4P',
        proyectoClinicaId,
        clinicaId,
        'completada',
        'Orden finalizada y probada en banco 24 h. Pendiente coordinar retiro o entrega.',
        null,
        margen5,
        precioVenta5,
        '2026-12-12T10:00:00.000Z',
        NOW,
      );
      totalChanges += cmd5Res.changes;
      const cmd5Id = Number(cmd5Res.lastInsertRowid);

      totalChanges += (await insertItem.run(
        cmd5Id,
        'Letrero Neón Flex "SONRISA"',
        '140x50 cm',
        1,
        'Base acrílico transparente con separadores cromados',
      )).changes;
      totalChanges += (await insertItem.run(
        cmd5Id,
        'Pendón Roll-up',
        '80x200 cm',
        2,
        'Estructura aluminio con lona mate y bolso de transporte',
      )).changes;

      const c1Res = await insertEtapa.run(
        cmd5Id,
        roleIds.get('disenador')!,
        'Diseño',
        1,
        'completada',
        '2026-12-12T11:00:00.000Z',
        '2026-12-12T16:00:00.000Z',
      );
      const c1Id = Number(c1Res.lastInsertRowid);
      totalChanges += c1Res.changes;
      totalChanges += (await insertChecklist.run(
        c1Id,
        'Trazar recorrido de manguera Neón Flex',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-12T14:00:00.000Z',
      )).changes;
      totalChanges += (await insertChecklist.run(
        c1Id,
        'Preparar artes 80x200 cm para 2 pendones Roll-up',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-12T16:00:00.000Z',
      )).changes;

      const c2Res = await insertEtapa.run(
        cmd5Id,
        roleIds.get('fabricador')!,
        'Fabricación',
        2,
        'completada',
        '2026-12-13T09:00:00.000Z',
        '2026-12-13T17:00:00.000Z',
      );
      const c2Id = Number(c2Res.lastInsertRowid);
      totalChanges += c2Res.changes;
      totalChanges += (await insertChecklist.run(
        c2Id,
        'Ranurar base de acrílico y preparar perforaciones',
        1,
        empleadoIds.get('fabricador')!,
        '2026-12-13T13:00:00.000Z',
      )).changes;
      totalChanges += (await insertChecklist.run(
        c2Id,
        'Soldar circuitos Neón Flex 12V y prueba de polaridad',
        1,
        empleadoIds.get('fabricador')!,
        '2026-12-13T17:00:00.000Z',
      )).changes;

      const c3Res = await insertEtapa.run(
        cmd5Id,
        roleIds.get('armador')!,
        'Armado',
        3,
        'completada',
        '2026-12-14T09:00:00.000Z',
        '2026-12-14T15:00:00.000Z',
      );
      const c3Id = Number(c3Res.lastInsertRowid);
      totalChanges += c3Res.changes;
      totalChanges += (await insertChecklist.run(
        c3Id,
        'Ensamblar 2 estructuras Roll-up con lonas tensadas',
        1,
        empleadoIds.get('armador')!,
        '2026-12-14T12:00:00.000Z',
      )).changes;
      totalChanges += (await insertChecklist.run(
        c3Id,
        'Prueba continua de encendido Neón Flex 12V',
        1,
        empleadoIds.get('armador')!,
        '2026-12-14T15:00:00.000Z',
      )).changes;

      const c4Res = await insertEtapa.run(
        cmd5Id,
        roleIds.get('instalador')!,
        'Instalación',
        4,
        'completada',
        '2026-12-15T09:00:00.000Z',
        '2026-12-15T12:30:00.000Z',
      );
      const c4Id = Number(c4Res.lastInsertRowid);
      totalChanges += c4Res.changes;
      totalChanges += (await insertChecklist.run(
        c4Id,
        'Fijar letrero en recepción con separadores cromados',
        1,
        empleadoIds.get('instalador')!,
        '2026-12-15T11:15:00.000Z',
      )).changes;
      totalChanges += (await insertChecklist.run(
        c4Id,
        'Ubicar pendones y validar conformidad con recepción',
        1,
        empleadoIds.get('instalador')!,
        '2026-12-15T12:30:00.000Z',
      )).changes;

      for (const m of mats5) {
        const info = materialInfo.get(m.nombre)!;
        totalChanges += (await insertComandaMaterial.run(cmd5Id, info.id, m.cantidad, info.costo)).changes;
      }

      totalChanges += (await insertAdjunto.run(
        cmd5Id,
        'Artes_Neon_y_Rollup_Sonrisa.pdf',
        'https://drive.google.com/file/d/demo-cmd-0005-diseno/view',
        'diseno',
        empleadoIds.get('disenador')!,
        NOW,
      )).changes;
    }
  });

  // Backfill idempotente: asocia un modelo 3D a las comandas semilla que aún no lo tienen
  // (NO sobrescribe especificaciones ya guardadas ni datos reales de producción).
  for (const [codigo, spec] of Object.entries(SEED_SPECS_3D)) {
    const res = await db.run(
      `UPDATE comandas SET especificacion_3d_json = ?
       WHERE codigo_comanda = ? AND especificacion_3d_json IS NULL`,
      [JSON.stringify(spec), codigo],
    );
    totalChanges += res.changes;
  }

  return { seeded: totalChanges > 0 };
}

function isExecutedDirectly(): boolean {
  if (!process.argv[1]) return false;
  return resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
}

if (isExecutedDirectly()) {
  void (async () => {
    await import('dotenv/config');
    const db = await openDatabase();
    try {
      const result = await seedDatabase(db);
      const tables = [
        'roles',
        'empleados',
        'sesiones_empleados',
        'clientes',
        'proyectos',
        'comandas',
        'comanda_items',
        'comanda_etapas',
        'comanda_checklist',
        'materiales',
        'comanda_materiales',
        'adjuntos',
      ];
      const counts: Record<string, number> = {};
      for (const table of tables) {
        const row = await db.get<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table}`);
        counts[table] = Number(row?.count ?? 0);
      }
      console.log(
        JSON.stringify(
          { target: db.isRemote ? 'turso-remote' : db.url, seeded: result.seeded, counts },
          null,
          2,
        ),
      );
    } finally {
      db.close();
    }
  })().catch((err) => {
    console.error('[seed] Error al ejecutar seed:', err);
    process.exit(1);
  });
}
