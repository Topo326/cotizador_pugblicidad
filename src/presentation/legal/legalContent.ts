export type LegalDocId = 'privacidad' | 'terminos' | 'cookies';

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: readonly string[];
  bullets?: readonly string[];
}

export interface CookieInventoryRow {
  name: string;
  category: 'essential' | 'preferences' | 'analytics';
  categoryLabel: string;
  storage: string;
  duration: string;
  purpose: string;
}

export interface LegalDocument {
  id: LegalDocId;
  tabLabel: string;
  title: string;
  subtitle: string;
  notice: string;
  sections: readonly LegalSection[];
}

export const LEGAL_VERSION = '2026-01';
export const LEGAL_UPDATED_AT = '23 de diciembre de 2026';

export const COOKIE_INVENTORY: readonly CookieInventoryRow[] = [
  {
    name: 'pug_session',
    category: 'essential',
    categoryLabel: 'Estrictamente necesarias',
    storage: 'Cookie HTTP HttpOnly (Servidor)',
    duration: '12 horas',
    purpose: 'Autenticación de personal de taller y administración.',
  },
  {
    name: 'pug_staff_gate',
    category: 'essential',
    categoryLabel: 'Estrictamente necesarias',
    storage: 'Cookie HTTP HttpOnly (Servidor)',
    duration: '12 horas',
    purpose: 'Verificación de código de acceso al portal de trabajadores.',
  },
  {
    name: 'pugblicidad.cookie_consent',
    category: 'essential',
    categoryLabel: 'Estrictamente necesarias',
    storage: 'localStorage (Navegador)',
    duration: '12 meses',
    purpose: 'Registro de preferencias de cookies y aceptación de términos.',
  },
  {
    name: 'pugblicidad.theme',
    category: 'preferences',
    categoryLabel: 'Preferencias',
    storage: 'localStorage (Navegador)',
    duration: 'Persistente',
    purpose: 'Recuerda la selección de tema claro u oscuro.',
  },
  {
    name: 'pugblicidad.session_hint',
    category: 'preferences',
    categoryLabel: 'Preferencias',
    storage: 'localStorage (Navegador)',
    duration: 'Sesión',
    purpose:
      'Indicador no sensible para evitar consultas innecesarias de sesión en la portada pública.',
  },
  {
    name: 'pugblicidad.staff_gate',
    category: 'preferences',
    categoryLabel: 'Preferencias',
    storage: 'sessionStorage (Navegador)',
    duration: 'Pestaña actual',
    purpose: 'Estado visual del portal de trabajadores en la pestaña actual.',
  },
  {
    name: 'Borrador y cesta del cotizador 3D',
    category: 'preferences',
    categoryLabel: 'Preferencias',
    storage: 'localStorage (Navegador)',
    duration: 'Persistente (solo administración)',
    purpose: 'Conserva temporalmente cálculos y configuración del cotizador.',
  },
  {
    name: 'Sin rastreadores activos',
    category: 'analytics',
    categoryLabel: 'Analítica',
    storage: 'Ninguno (0 cookies de terceros)',
    duration: 'No aplica',
    purpose:
      'Categoría reservada únicamente para métricas anónimas futuras si el usuario otorga consentimiento expreso.',
  },
];

export const LEGAL_DOCUMENTS: Record<LegalDocId, LegalDocument> = {
  privacidad: {
    id: 'privacidad',
    tabLabel: 'Privacidad y Seguridad',
    title: 'Política de Privacidad y Seguridad de la Información',
    subtitle:
      'Tratamiento, protección y derechos de acceso a datos personales en la plataforma web y operativa de Pugblicidad conforme al ordenamiento jurídico de la República Bolivariana de Venezuela.',
    notice:
      'Aviso de titularidad: Pugblicidad opera desde Maracaibo, Estado Zulia, República Bolivariana de Venezuela. Antes del lanzamiento comercial definitivo deberán completarse los datos fiscales oficiales: [COMPLETAR RAZÓN SOCIAL / RIF / DOMICILIO FISCAL / CORREO LEGAL].',
    sections: [
      {
        id: 'marco-legal',
        heading: '1. Marco jurídico aplicable',
        paragraphs: [
          'La presente Política de Privacidad y Seguridad de la Información regula la recopilación, uso, resguardo y acceso a los datos personales tratados a través de la plataforma digital de Pugblicidad, en estricta observancia de la legislación vigente en la República Bolivariana de Venezuela.',
        ],
        bullets: [
          'Constitución de la República Bolivariana de Venezuela (CRBV): artículo 28 (derecho de habeas data, acceso, actualización, rectificación y destrucción de datos erróneos o ilegítimos), artículo 48 (secreto e inviolabilidad de las comunicaciones privadas) y artículo 60 (protección del honor, vida privada, intimidad, confidencialidad y límites al uso de la informática).',
          'Ley Especial contra los Delitos Informáticos (LECDI, Gaceta Oficial N.º 37.313): artículos 6 (acceso indebido), 7 (sabotaje o daño a sistemas), 11 (espionaje informático), 20 (violación de la privacidad de la data o información personal), 21 (violación de la privacidad de las comunicaciones) y 22 (revelación indebida de data o información personal).',
          'Decreto con Fuerza de Ley sobre Mensajes de Datos y Firmas Electrónicas (Gaceta Oficial N.º 37.148): reconocimiento de la eficacia jurídica y probatoria de los mensajes de datos y registros electrónicos de consentimiento.',
          'Ley Orgánica de Telecomunicaciones (LOTEL): principios de confidencialidad, respeto e integridad en el intercambio electrónico de comunicaciones.',
        ],
      },
      {
        id: 'responsable',
        heading: '2. Responsable del tratamiento',
        paragraphs: [
          'El responsable del tratamiento de los datos personales recabados mediante este sitio web y su sistema interno de comandas es Pugblicidad, con sede operativa en Maracaibo, Estado Zulia, República Bolivariana de Venezuela.',
          'Identificación fiscal y legal pendiente de consolidación previa a operación comercial plena: [COMPLETAR RAZÓN SOCIAL / RIF / DOMICILIO FISCAL]. Canal oficial para solicitudes de privacidad y seguridad: [COMPLETAR CORREO LEGAL].',
        ],
      },
      {
        id: 'categorias-datos',
        heading: '3. Categorías de datos tratados',
        paragraphs: [
          'Pugblicidad aplica el principio de minimización de datos, recabando únicamente la información estrictamente necesaria para la atención comercial, presupuestación, fabricación, instalación y gestión operativa:',
        ],
        bullets: [
          'Datos de identificación y contacto del cliente: nombre o razón social, número telefónico o WhatsApp, correo electrónico y dirección de entrega o instalación cuando el servicio lo requiera.',
          'Datos de proyecto y producción: especificaciones técnicas, medidas, materiales, referencias visuales, logotipos y archivos vectoriales (.SVG u otros formatos) suministrados voluntariamente.',
          'Datos fiscales y de facturación: Registro de Información Fiscal (RIF), razón social y domicilio fiscal requeridos para la emisión de documentos conforme a la normativa tributaria del SENIAT.',
          'Datos de seguimiento de comanda: código único de seguimiento y estados de producción visibles para el titular de la orden (con enmascaramiento de nombres en la consulta pública).',
          'Datos técnicos y de acceso del personal autorizado: credenciales internas cifradas, registros de sesión, controles de rol y eventos de auditoría indispensables para la seguridad de la plataforma.',
        ],
      },
      {
        id: 'finalidades',
        heading: '4. Finalidades del tratamiento',
        paragraphs: [
          'Los datos recopilados se utilizan exclusivamente para finalidades legítimas, determinadas y vinculadas con la relación comercial o precontractual:',
        ],
        bullets: [
          'Elaboración, ajuste y validación técnica de cotizaciones estimadas y presupuestos definitivos.',
          'Planificación, fabricación, control de calidad, despacho e instalación de trabajos publicitarios personalizados.',
          'Consulta del estado de avance de comandas mediante código confidencial de seguimiento.',
          'Cumplimiento de obligaciones contables, administrativas y de facturación conforme a la normativa vigente del Servicio Nacional Integrado de Administración Aduanera y Tributaria (SENIAT).',
          'Prevención de accesos no autorizados, fraudes, abuso de la plataforma y atención de incidentes de seguridad informática.',
        ],
      },
      {
        id: 'medidas-seguridad',
        heading: '5. Medidas técnicas y organizativas de seguridad',
        paragraphs: [
          'De conformidad con los deberes de resguardo y prevención previstos en la LECDI y el artículo 60 de la CRBV, la plataforma implementa controles técnicos reales orientados a proteger la confidencialidad, integridad y disponibilidad de la información:',
        ],
        bullets: [
          'Cifrado en tránsito mediante protocolo HTTPS/TLS en las comunicaciones entre el navegador y los servicios del sistema.',
          'Almacenamiento seguro de contraseñas del personal mediante función de derivación y hash criptográfico scrypt con salt aleatorio; nunca se almacenan contraseñas en texto plano.',
          'Cookies de sesión HTTP con atributo HttpOnly gestionadas por el servidor, reduciendo el riesgo de lectura desde scripts en el navegador.',
          'Control de acceso basado en roles (RBAC) validado directamente en la base de datos y en la capa de servidor antes de ejecutar operaciones protegidas.',
          'Enmascaramiento de nombres en la vista pública de consulta de comandas para evitar la exposición innecesaria de datos identificativos de clientes.',
          'Consultas parametrizadas hacia la base de datos para mitigar inyección SQL.',
          'Política de Seguridad de Contenido (CSP), renderizado seguro contra secuencias de comandos en sitios cruzados (XSS) y protecciones frente a falsificación de solicitudes en sitios cruzados (CSRF).',
          'Limitación de tasa de peticiones (rate limiting) en puntos sensibles para mitigar intentos automatizados de fuerza bruta o abuso.',
        ],
      },
      {
        id: 'derechos-habeas-data',
        heading: '6. Derechos de habeas data (Art. 28 CRBV)',
        paragraphs: [
          'Toda persona titular de datos personales tiene garantizado el ejercicio gratuito y directo de sus derechos constitucionales de habeas data frente a Pugblicidad:',
        ],
        bullets: [
          'Acceso: conocer qué información personal consta en nuestros registros y cuál es la finalidad de su tratamiento.',
          'Actualización: mantener vigentes los datos de contacto, entrega o facturación asociados a sus solicitudes y comandas.',
          'Rectificación: solicitar la corrección inmediata de datos inexactos, incompletos o desactualizados.',
          'Supresión o destrucción: requerir la eliminación de datos erróneos o cuyo tratamiento ya no resulte necesario, sin perjuicio de las obligaciones legales de conservación fiscal o contractual.',
        ],
      },
      {
        id: 'conservacion-no-comercializacion',
        heading: '7. Conservación y prohibición de comercialización de datos',
        paragraphs: [
          'Pugblicidad no vende, alquila, cede ni comercializa datos personales con terceros, agencias de publicidad o redes de rastreo externas. El acceso está restringido al personal interno estrictamente autorizado según su función y a los proveedores de infraestructura tecnológica indispensables para operar el servicio bajo deber de confidencialidad.',
          'Los datos asociados a cotizaciones no concretadas se conservarán únicamente durante el tiempo razonable de seguimiento comercial. Los registros vinculados con operaciones contratadas y facturadas se resguardarán durante los plazos de prescripción y archivo exigidos por la normativa fiscal y mercantil venezolana.',
        ],
      },
      {
        id: 'contacto-cambios',
        heading: '8. Canal de contacto y actualizaciones',
        paragraphs: [
          'Para ejercer derechos de habeas data, reportar incidentes de seguridad o formular consultas sobre esta política, el titular puede escribir al canal oficial: [COMPLETAR CORREO LEGAL] o acudir al domicilio operativo en Maracaibo, Estado Zulia, Venezuela, indicando su nombre completo, medio de respuesta y descripción de la solicitud.',
          'Pugblicidad podrá actualizar esta política para reflejar cambios normativos, técnicos u operativos. Cada modificación será publicada en esta misma sección indicando la nueva versión y fecha de actualización.',
        ],
      },
    ],
  },
  terminos: {
    id: 'terminos',
    tabLabel: 'Términos y Condiciones',
    title: 'Términos y Condiciones de Uso y Contratación',
    subtitle:
      'Condiciones generales que rigen el acceso a la plataforma digital, el uso del cotizador referencial 3D y la contratación de trabajos publicitarios a medida con Pugblicidad.',
    notice:
      'Importante: los montos generados por el cotizador 3D son estimaciones referenciales en dólares estadounidenses (USD) y no constituyen oferta vinculante definitiva ni factura fiscal hasta su validación técnica por Pugblicidad y emisión conforme a la normativa SENIAT.',
    sections: [
      {
        id: 'consentimiento-electronico',
        heading: '1. Aceptación y validez del consentimiento electrónico',
        paragraphs: [
          'El acceso, navegación, envío de solicitudes de presupuesto, aprobación electrónica de arte o registro de preferencias en la plataforma de Pugblicidad implica la aceptación expresa de estos Términos y Condiciones.',
          'Conforme al Decreto con Fuerza de Ley sobre Mensajes de Datos y Firmas Electrónicas (Gaceta Oficial N.º 37.148, artículos 4, 15 y 16), las manifestaciones de voluntad, confirmaciones, presupuestos aceptados y mensajes de datos intercambiados por medios electrónicos entre las partes poseen plena validez jurídica, atribuibilidad y eficacia probatoria equivalente a los soportes físicos en los términos establecidos por la ley.',
        ],
      },
      {
        id: 'cotizador-referencial',
        heading: '2. Naturaleza referencial del cotizador 3D',
        paragraphs: [
          'En respeto del derecho de los usuarios a recibir información clara, adecuada y no engañosa consagrado en el artículo 117 de la CRBV y la normativa venezolana de protección al usuario y consumidor, se deja constancia de que los cálculos generados por el cotizador 3D expresados en USD tienen carácter estrictamente referencial y orientativo.',
          'Todo presupuesto definitivo queda sujeto a:',
        ],
        bullets: [
          'Verificación técnica de viabilidad, espesores, acabados, iluminación LED y disponibilidad real de insumos en taller.',
          'Medición en sitio, inspección estructural de fachada o superficie y validación de condiciones de instalación cuando aplique.',
          'Confirmación escrita de precio final, modalidad de pago y condiciones de facturación emitida conforme a la normativa tributaria vigente del SENIAT.',
        ],
      },
      {
        id: 'produccion-medida',
        heading: '3. Producción personalizada a medida, anticipos y garantías',
        paragraphs: [
          'Pugblicidad elabora piezas publicitarias personalizadas bajo pedido, incluyendo corpóreos 3D, corte y grabado láser, trabajos en acrílico y MDF, impresión de lonas y banners, vinilos, stickers, impresión DTF, cajas de luz y señalética corporativa. Al tratarse de bienes fabricados específicamente para la identidad y dimensiones de cada cliente, rigen las siguientes condiciones:',
        ],
        bullets: [
          'Aprobación previa de arte: el cliente debe revisar y aprobar ortografía, colores de referencia, proporciones y dimensiones del diseño final antes del inicio de fabricación.',
          'Anticipos y programación: el inicio de compra de materiales y producción en taller se activa únicamente tras la confirmación del anticipo acordado en el presupuesto definitivo.',
          'Plazos de entrega: los tiempos estimados de fabricación e instalación son referenciales y comienzan a computarse una vez recibidos el anticipo y la aprobación definitiva del arte; pueden variar por causas de fuerza mayor, fallas eléctricas o interrupciones ajenas al taller.',
          'Garantía de fabricación e instalación: Pugblicidad responde por defectos de mano de obra, corte, ensamblaje o montaje atribuibles directamente al taller, siempre que la pieza sea utilizada bajo condiciones normales de uso y mantenimiento.',
          'Política de no devolución en personalizados: una vez iniciada la fabricación personalizada tras la aprobación del cliente, no procederán cancelaciones, cambios de diseño ni devoluciones de dinero por arrepentimiento o errores presentes en el arte aprobado, salvo defecto de fabricación imputable al taller.',
        ],
      },
      {
        id: 'propiedad-intelectual',
        heading: '4. Propiedad intelectual y archivos suministrados',
        paragraphs: [
          'En cumplimiento de la Ley sobre el Derecho de Autor (Gaceta Oficial N.º 4.638 Extraordinario) y la normativa de propiedad industrial vigente en la República Bolivariana de Venezuela, el cliente declara y garantiza ser titular legítimo o contar con autorización expresa y suficiente para reproducir los logotipos, marcas, tipografías, fotografías, ilustraciones y archivos vectoriales (.SVG u otros formatos) que entregue a Pugblicidad.',
          'El cliente asume la responsabilidad frente a cualquier reclamación de terceros derivada del uso no autorizado de material protegido suministrado para la fabricación de su pedido. Por su parte, los diseños originales, software, interfaz, fotografías del portafolio y código fuente del sitio pertenecen exclusivamente a Pugblicidad o a sus licenciantes.',
        ],
      },
      {
        id: 'codigo-seguimiento',
        heading: '5. Confidencialidad del código de seguimiento de comanda',
        paragraphs: [
          'Cuando Pugblicidad asigne un código único de seguimiento para consultar el estado de avance de una comanda, dicho identificador debe ser resguardado con diligencia por el cliente. El cliente se compromete a compartirlo únicamente con personas autorizadas de su organización y a notificar de inmediato cualquier sospecha de uso indebido.',
        ],
      },
      {
        id: 'uso-aceptable',
        heading: '6. Uso aceptable y prohibiciones de seguridad',
        paragraphs: [
          'El usuario se obliga a utilizar la plataforma de forma lícita, diligente y respetuosa. De acuerdo con la Ley Especial contra los Delitos Informáticos (LECDI), queda estrictamente prohibido:',
        ],
        bullets: [
          'Intentar accesos no autorizados a cuentas internas, paneles de administración, portal de trabajadores o bases de datos.',
          'Realizar pruebas de fuerza bruta, escaneos intrusivos, inyección de código, sabotaje o alteración de la disponibilidad del servicio.',
          'Ejecutar extracción masiva o automatizada de información, precios internos, registros de comandas o contenidos protegidos.',
          'Suplantar identidad, enviar archivos maliciosos o utilizar los canales de contacto para fines ilícitos o fraudulentos.',
        ],
      },
      {
        id: 'limitacion-responsabilidad',
        heading: '7. Limitación de responsabilidad',
        paragraphs: [
          'Pugblicidad procura mantener la disponibilidad y exactitud técnica de la plataforma, aunque no garantiza la ausencia absoluta de interrupciones temporales por mantenimiento, actualizaciones o fallas de conectividad de terceros. La responsabilidad de Pugblicidad por cualquier incidencia contractual se limita al monto efectivamente pagado por la pieza o servicio objeto de reclamo, sin perjuicio de los derechos irrenunciables establecidos por la legislación venezolana.',
        ],
      },
      {
        id: 'ley-jurisdiccion',
        heading: '8. Ley aplicable y jurisdicción competente',
        paragraphs: [
          'Estos Términos y Condiciones se rigen e interpretan conforme a las leyes de la República Bolivariana de Venezuela. Para cualquier controversia que no pueda resolverse de manera amistosa entre las partes, se fija como domicilio especial y exclusivo la jurisdicción de los tribunales competentes de la ciudad de Maracaibo, Estado Zulia, República Bolivariana de Venezuela.',
        ],
      },
    ],
  },
  cookies: {
    id: 'cookies',
    tabLabel: 'Política de Cookies',
    title: 'Política de Cookies y Almacenamiento Local',
    subtitle:
      'Información transparente sobre las cookies HTTP y mecanismos de almacenamiento local utilizados por Pugblicidad, sus categorías, duración y control por parte del usuario.',
    notice:
      'Estado actual de rastreo: esta plataforma opera con 0 cookies publicitarias y 0 cookies analíticas de terceros activas. Usted puede revisar o revocar sus preferencias en cualquier momento desde el botón «Configurar preferencias de cookies».',
    sections: [
      {
        id: 'que-son',
        heading: '1. ¿Qué son las cookies HTTP y el almacenamiento local?',
        paragraphs: [
          'Las cookies HTTP son pequeños fragmentos de información enviados por el servidor y almacenados por el navegador para mantener sesiones seguras o verificar accesos autorizados. Adicionalmente, las aplicaciones web modernas emplean almacenamiento local del navegador (localStorage y sessionStorage) para recordar preferencias visuales o estados técnicos sin transferir esos datos innecesariamente en cada solicitud.',
          'El uso de estos mecanismos por parte de Pugblicidad se limita a lo indispensable para la seguridad, continuidad operativa y experiencia de uso, en concordancia con los principios de privacidad y confidencialidad de la CRBV y la LECDI.',
        ],
      },
      {
        id: 'categorias',
        heading: '2. Categorías empleadas en la plataforma',
        paragraphs: [
          'Las cookies y claves de almacenamiento declaradas en el inventario tabular inferior se clasifican en tres categorías claramente diferenciadas:',
        ],
        bullets: [
          'Estrictamente necesarias: garantizan la autenticación segura del personal autorizado, la verificación de acceso al portal de trabajadores y el registro de su elección de consentimiento. No pueden desactivarse porque sostienen la seguridad y operatividad básica.',
          'Preferencias: recuerdan elecciones de interfaz y optimizaciones locales no sensibles (como tema claro u oscuro, estado visual de pestaña o borradores administrativos del cotizador).',
          'Analítica: categoría actualmente inactiva (sin rastreadores ni cookies de terceros). Solo se activaría en el futuro para métricas anónimas agregadas si el usuario otorga su consentimiento expreso e informado.',
        ],
      },
      {
        id: 'revocacion',
        heading: '3. Cómo modificar o revocar su consentimiento',
        paragraphs: [
          'Usted puede modificar, retirar o actualizar sus preferencias de cookies en cualquier momento mediante el botón «Configurar preferencias de cookies» disponible al pie de esta página y en los controles legales del sitio. La revocación no afecta la licitud del tratamiento efectuado con anterioridad ni impide la navegación pública por el portafolio comercial.',
          'La lista completa y actualizada de cada cookie HTTP y clave de almacenamiento local se muestra en la tabla de inventario ubicada a continuación.',
        ],
      },
      {
        id: 'gestion-navegador',
        heading: '4. Gestión desde su navegador',
        paragraphs: [
          'Adicionalmente, todo usuario puede bloquear, limitar o eliminar cookies y datos locales desde la configuración de privacidad de su navegador (Chrome, Firefox, Safari, Edge u otros). Tenga en cuenta que bloquear las cookies estrictamente necesarias impedirá iniciar sesión en el portal interno de taller y administración.',
        ],
      },
    ],
  },
};
