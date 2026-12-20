import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_DB_PATH, openDatabase, type SqlDatabase } from './database.js';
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
export function seedDatabase(db: SqlDatabase): { seeded: boolean } {
  let totalChanges = 0;

  const runSeed = db.transaction(() => {
    // 1. Roles (10: Admin + 9 operativos incluyendo Corte Láser)
    const insertRole = db.prepare(
      `INSERT OR IGNORE INTO roles
        (codigo, nombre, descripcion, es_admin, puede_crear_comandas, puede_ver_costos)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const getRoleByCodigo = db.prepare<{ id: number }, [string]>(
      'SELECT id FROM roles WHERE codigo = ?',
    );

    const roleIds = new Map<string, number>();
    for (const role of ROLES_SEED) {
      totalChanges += insertRole.run(
        role.codigo,
        role.nombre,
        role.descripcion,
        role.es_admin,
        role.puede_crear_comandas,
        role.puede_ver_costos,
      ).changes;
      const row = getRoleByCodigo.get(role.codigo);
      if (!row) throw new Error(`No se pudo resolver rol "${role.codigo}"`);
      roleIds.set(role.codigo, row.id);
    }

    // 2. Empleados (10)
    const getEmpleadoByUsuario = db.prepare<{ id: number }, [string]>(
      'SELECT id FROM empleados WHERE usuario = ?',
    );
    const insertEmpleado = db.prepare(
      `INSERT OR IGNORE INTO empleados
        (rol_id, nombre, usuario, password_hash, activo, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
    );

    const empleadoIds = new Map<string, number>();
    for (const emp of EMPLOYEES_SEED) {
      const existing = getEmpleadoByUsuario.get(emp.usuario);
      if (existing) {
        empleadoIds.set(emp.usuario, existing.id);
        continue;
      }
      const rolId = roleIds.get(emp.rolCodigo)!;
      const res = insertEmpleado.run(
        rolId,
        emp.nombre,
        emp.usuario,
        hashPassword(emp.plainPassword),
        NOW,
      );
      totalChanges += res.changes;
      const row = getEmpleadoByUsuario.get(emp.usuario);
      if (!row) throw new Error(`No se pudo resolver empleado "${emp.usuario}"`);
      empleadoIds.set(emp.usuario, row.id);
    }

    // 3. Materiales (14)
    const insertMaterial = db.prepare(
      `INSERT OR IGNORE INTO materiales
        (nombre, unidad, costo_unitario_actual, activo)
       VALUES (?, ?, ?, 1)`,
    );
    const getMaterialByNombre = db.prepare<{ id: number; costo_unitario_actual: number }, [string]>(
      'SELECT id, costo_unitario_actual FROM materiales WHERE nombre = ?',
    );

    const materialInfo = new Map<string, { id: number; costo: number }>();
    for (const mat of MATERIALS_SEED) {
      totalChanges += insertMaterial.run(mat.nombre, mat.unidad, mat.costo_unitario_actual).changes;
      const row = getMaterialByNombre.get(mat.nombre);
      if (!row) throw new Error(`No se pudo resolver material "${mat.nombre}"`);
      materialInfo.set(mat.nombre, { id: row.id, costo: row.costo_unitario_actual });
    }

    // 4. Clientes (2)
    const findCliente = db.prepare<{ id: number }, [string, string]>(
      'SELECT id FROM clientes WHERE nombre = ? AND documento = ?',
    );
    const insertCliente = db.prepare(
      `INSERT INTO clientes (nombre, documento, telefono, email, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    );

    const ensureCliente = (
      nombre: string,
      documento: string,
      telefono: string,
      email: string,
    ): number => {
      const existing = findCliente.get(nombre, documento);
      if (existing) return existing.id;
      const res = insertCliente.run(nombre, documento, telefono, email, NOW);
      totalChanges += res.changes;
      return Number(res.lastInsertRowid);
    };

    const yeidibethId = ensureCliente(
      'Yeidibeth Esperanza',
      '28.110.147',
      '+58 412 555 0147',
      'yeidibeth@ejemplo.com',
    );
    const cafeCentralId = ensureCliente(
      'Café Central C.A.',
      'J-40123456-0',
      '+58 414 555 0199',
      'gerencia@cafecentral.com',
    );

    // 5. Proyectos (2)
    const findProyecto = db.prepare<{ id: number }, [number, string]>(
      'SELECT id FROM proyectos WHERE cliente_id = ? AND nombre = ?',
    );
    const insertProyecto = db.prepare(
      `INSERT INTO proyectos (cliente_id, nombre, descripcion, created_at)
       VALUES (?, ?, ?, ?)`,
    );

    const ensureProyecto = (clienteId: number, nombre: string, descripcion: string): number => {
      const existing = findProyecto.get(clienteId, nombre);
      if (existing) return existing.id;
      const res = insertProyecto.run(clienteId, nombre, descripcion, NOW);
      totalChanges += res.changes;
      return Number(res.lastInsertRowid);
    };

    const proyectoCuadrosId = ensureProyecto(
      yeidibethId,
      'Cuadros Decorativos en MDF',
      'Producción de cuadros fotográficos en MDF cortados en láser con laminado mate en vinilo.',
    );
    const proyectoFachadaId = ensureProyecto(
      cafeCentralId,
      'Fachada ACM + Corpóreos 3D',
      'Revestimiento exterior en Alucobond azul con letras corpóreas iluminadas, marquesina y reflectores.',
    );

    // Helpers de inserción para comandas y sus hijos
    const findComanda = db.prepare<{ id: number }, [string]>(
      'SELECT id FROM comandas WHERE codigo_comanda = ?',
    );
    const insertComanda = db.prepare(
      `INSERT INTO comandas (
        codigo_comanda, proyecto_id, cliente_id, estado_general, notas_internas,
        especificacion_3d_json, margen_pct, precio_venta_usd, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertItem = db.prepare(
      `INSERT INTO comanda_items (comanda_id, producto, medida, cantidad, especificaciones)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const insertEtapa = db.prepare(
      `INSERT INTO comanda_etapas
        (comanda_id, rol_id, nombre_etapa, orden, estado, iniciada_at, completada_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const insertChecklist = db.prepare(
      `INSERT INTO comanda_checklist
        (etapa_id, descripcion, completado, completado_por, completado_at)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const insertComandaMaterial = db.prepare(
      `INSERT INTO comanda_materiales
        (comanda_id, material_id, cantidad, costo_unitario_snapshot)
       VALUES (?, ?, ?, ?)`,
    );
    const insertAdjunto = db.prepare(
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

    // 6A. Comanda CMD-2026-0001 — Yeidibeth Esperanza (Cuadros Decorativos en MDF)
    if (!findComanda.get('CMD-2026-0001')) {
      const mats1 = [
        { nombre: 'MDF', cantidad: 2 },
        { nombre: 'Vinilo', cantidad: 1.5 },
      ] as const;
      const margen1 = 45;
      const { precioVenta: precioVenta1 } = calcPrecioVenta(mats1, margen1);

      const cmd1Res = insertComanda.run(
        'CMD-2026-0001',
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
      totalChanges += insertItem.run(
        cmd1Id,
        'Cuadro de fotografía en MDF',
        '30x30 cm',
        2,
        'Corte láser + laminado mate en vinilo',
      ).changes;
      totalChanges += insertItem.run(
        cmd1Id,
        'Cuadro de fotografía en MDF',
        '50x60 cm',
        1,
        'Marco biselado con gancho trasero',
      ).changes;

      // Etapas + Checklist
      const e1Res = insertEtapa.run(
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
      totalChanges += insertChecklist.run(
        e1Id,
        'Ajustar resolución de fotografías y márgenes de sangrado',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-18T16:45:00.000Z',
      ).changes;
      totalChanges += insertChecklist.run(
        e1Id,
        'Exportar vectores de corte para MDF 30x30 y 50x60',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-18T17:30:00.000Z',
      ).changes;

      const e2Res = insertEtapa.run(
        cmd1Id,
        roleIds.get('plotter')!,
        'Plotter',
        2,
        'en_proceso',
        '2026-12-19T09:30:00.000Z',
        null,
      );
      totalChanges += e2Res.changes;
      const e2Id = Number(e2Res.lastInsertRowid);
      totalChanges += insertChecklist.run(
        e2Id,
        'Imprimir vinilos fotográficos en alta definición',
        1,
        empleadoIds.get('plotter')!,
        '2026-12-19T12:10:00.000Z',
      ).changes;
      totalChanges += insertChecklist.run(
        e2Id,
        'Laminar en frío y perfilar bordes',
        0,
        null,
        null,
      ).changes;

      const e3Res = insertEtapa.run(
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
      totalChanges += insertChecklist.run(
        e3Id,
        'Cortar 2 bases MDF 30x30 y 1 base MDF 50x60',
        0,
        null,
        null,
      ).changes;
      totalChanges += insertChecklist.run(
        e3Id,
        'Lijar cantos y verificar escuadra',
        0,
        null,
        null,
      ).changes;

      const e4Res = insertEtapa.run(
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
      totalChanges += insertChecklist.run(
        e4Id,
        'Aplicar vinilos laminados sobre MDF sin burbujas',
        0,
        null,
        null,
      ).changes;
      totalChanges += insertChecklist.run(
        e4Id,
        'Instalar colgadores y embalar para entrega',
        0,
        null,
        null,
      ).changes;

      // Materiales (snapshot histórico)
      for (const m of mats1) {
        const info = materialInfo.get(m.nombre)!;
        totalChanges += insertComandaMaterial.run(cmd1Id, info.id, m.cantidad, info.costo).changes;
      }

      // Adjuntos
      totalChanges += insertAdjunto.run(
        cmd1Id,
        'Artes_Cuadros_MDF_Final.pdf',
        'https://drive.google.com/drive/folders/demo-cmd-0001-diseno',
        'diseno',
        empleadoIds.get('disenador')!,
        NOW,
      ).changes;
      totalChanges += insertAdjunto.run(
        cmd1Id,
        'Referencia_Fotos_Cliente.jpg',
        'https://drive.google.com/file/d/demo-cmd-0001-ref/view',
        'referencia',
        empleadoIds.get('atencion')!,
        NOW,
      ).changes;
      totalChanges += insertAdjunto.run(
        cmd1Id,
        'Comprobante_Anticipo_50pct.pdf',
        'https://drive.google.com/file/d/demo-cmd-0001-pago/view',
        'comprobante',
        empleadoIds.get('atencion')!,
        NOW,
      ).changes;
    }

    // 6B. Comanda CMD-2026-0002 — Café Central C.A. (Fachada ACM + Corpóreos 3D)
    if (!findComanda.get('CMD-2026-0002')) {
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

      const cmd2Res = insertComanda.run(
        'CMD-2026-0002',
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
      totalChanges += insertItem.run(
        cmd2Id,
        'Fachada Alucobond + Corpóreos 3D',
        '400x120 cm (faja 7 cm)',
        1,
        'Alero 45 cm, LED cálido frontal + halo, 4 reflectores 30W',
      ).changes;

      // Etapas + Checklist
      const f1Res = insertEtapa.run(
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
      totalChanges += insertChecklist.run(
        f1Id,
        'Vectorización 1:1 de logo CAFE CENTRAL y plano técnico ACM',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-17T16:00:00.000Z',
      ).changes;
      totalChanges += insertChecklist.run(
        f1Id,
        'Aprobación de render 3D nocturno con el cliente',
        1,
        empleadoIds.get('disenador')!,
        '2026-12-18T12:00:00.000Z',
      ).changes;

      const f2Res = insertEtapa.run(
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
      totalChanges += insertChecklist.run(
        f2Id,
        'Ranurado y plegado de paneles Alucobond',
        1,
        empleadoIds.get('fabricador')!,
        '2026-12-19T14:40:00.000Z',
      ).changes;
      totalChanges += insertChecklist.run(
        f2Id,
        'Armado de bastidor metálico y fajas 3D',
        0,
        null,
        null,
      ).changes;

      const f3Res = insertEtapa.run(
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
      totalChanges += insertChecklist.run(
        f3Id,
        'Distribución de módulos LED 12V y fuentes',
        0,
        null,
        null,
      ).changes;
      totalChanges += insertChecklist.run(
        f3Id,
        'Prueba de encendido nocturno',
        0,
        null,
        null,
      ).changes;

      const f4Res = insertEtapa.run(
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
      totalChanges += insertChecklist.run(
        f4Id,
        'Fijación con escuadras y nivelación en sitio',
        0,
        null,
        null,
      ).changes;
      totalChanges += insertChecklist.run(
        f4Id,
        'Entrega y fotos finales',
        0,
        null,
        null,
      ).changes;

      // Materiales (snapshot histórico)
      for (const m of mats2) {
        const info = materialInfo.get(m.nombre)!;
        totalChanges += insertComandaMaterial.run(cmd2Id, info.id, m.cantidad, info.costo).changes;
      }

      // Adjuntos
      totalChanges += insertAdjunto.run(
        cmd2Id,
        'Plano_Fachada_Cafe_Central.pdf',
        'https://drive.google.com/file/d/demo-cmd-0002-plano/view',
        'diseno',
        empleadoIds.get('disenador')!,
        NOW,
      ).changes;
      totalChanges += insertAdjunto.run(
        cmd2Id,
        'Foto_Fachada_Actual.jpg',
        'https://drive.google.com/file/d/demo-cmd-0002-foto/view',
        'referencia',
        empleadoIds.get('atencion')!,
        NOW,
      ).changes;
      totalChanges += insertAdjunto.run(
        cmd2Id,
        'Comprobante_Anticipo_Cafe.pdf',
        'https://drive.google.com/file/d/demo-cmd-0002-pago/view',
        'comprobante',
        empleadoIds.get('atencion')!,
        NOW,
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
