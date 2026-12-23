export type ErrorPrimaryAction = 'home' | 'login' | 'retry';
export type ErrorSecondaryAction = 'home' | 'consulta' | 'retry';

export interface HttpErrorSpec {
  status: number;
  codeLabel: string;
  title: string;
  message: string;
  suggestion: string;
  primaryAction: ErrorPrimaryAction;
  secondaryAction?: ErrorSecondaryAction;
}

type ErrorTemplate = Omit<HttpErrorSpec, 'status' | 'codeLabel'>;

const STRICT_STATUS_CODE_RE = /^\d{3}$/;
const UNSAFE_DETAIL_RE = /[\r\n\u0000-\u001f\u007f<>]|stack|\bat\s/i;
const MAX_CUSTOM_DETAIL_CHARS = 180;

const ERROR_TEMPLATES: Record<number, ErrorTemplate> = {
  400: {
    title: 'Solicitud inválida',
    message: 'La solicitud enviada contiene datos incompletos o con un formato no válido.',
    suggestion: 'Verifica la dirección o los datos ingresados e intenta nuevamente desde el inicio.',
    primaryAction: 'home',
    secondaryAction: 'consulta',
  },
  401: {
    title: 'Acceso no autorizado',
    message: 'Necesitas iniciar sesión para acceder a esta sección.',
    suggestion: 'Ingresa con tu cuenta de trabajador para continuar o vuelve a la página principal.',
    primaryAction: 'login',
    secondaryAction: 'home',
  },
  403: {
    title: 'Acceso restringido',
    message: 'No cuentas con los permisos necesarios para ver este recurso.',
    suggestion: 'Si crees que es un error, contacta al administrador o regresa al inicio.',
    primaryAction: 'home',
    secondaryAction: 'consulta',
  },
  404: {
    title: 'Página no encontrada',
    message: 'La dirección que buscas no existe, fue movida o ya no está disponible.',
    suggestion: 'Comprueba que el enlace esté bien escrito o vuelve al inicio para navegar por el sitio.',
    primaryAction: 'home',
    secondaryAction: 'consulta',
  },
  429: {
    title: 'Demasiadas solicitudes',
    message: 'Se han realizado demasiados intentos en poco tiempo.',
    suggestion: 'Espera unos segundos antes de volver a intentarlo.',
    primaryAction: 'retry',
    secondaryAction: 'home',
  },
  500: {
    title: 'Error interno del servidor',
    message: 'Ocurrió un inconveniente inesperado al procesar tu solicitud.',
    suggestion: 'Por favor, intenta nuevamente en unos momentos. Si el problema persiste, regresa al inicio.',
    primaryAction: 'retry',
    secondaryAction: 'home',
  },
  503: {
    title: 'Servicio temporalmente no disponible',
    message: 'El sistema no se encuentra disponible en este momento por mantenimiento o alta demanda.',
    suggestion: 'Vuelve a intentarlo en unos minutos.',
    primaryAction: 'retry',
    secondaryAction: 'home',
  },
};

const FALLBACK_4XX: ErrorTemplate = {
  title: 'Solicitud no procesada',
  message: 'No fue posible completar tu solicitud en este momento.',
  suggestion: 'Revisa el enlace o los datos enviados e intenta nuevamente desde el inicio.',
  primaryAction: 'home',
  secondaryAction: 'consulta',
};

const FALLBACK_5XX: ErrorTemplate = {
  title: 'Error del servidor',
  message: 'El servidor no pudo completar la operación debido a un problema temporal.',
  suggestion: 'Intenta nuevamente en unos momentos o vuelve a la página principal.',
  primaryAction: 'retry',
  secondaryAction: 'home',
};

/**
 * Valida un parámetro de código de error HTTP estrictamente numérico (3 dígitos)
 * dentro del rango [400, 599].
 */
export function parseErrorCodeParam(raw: string | null | undefined): number | null {
  if (typeof raw !== 'string' || !STRICT_STATUS_CODE_RE.test(raw)) {
    return null;
  }
  const code = Number.parseInt(raw, 10);
  if (!Number.isInteger(code) || code < 400 || code > 599) {
    return null;
  }
  return code;
}

function sanitizeCustomDetail(customDetail?: string): string | null {
  if (typeof customDetail !== 'string') {
    return null;
  }
  if (UNSAFE_DETAIL_RE.test(customDetail)) {
    return null;
  }
  const trimmed = customDetail.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_CUSTOM_DETAIL_CHARS) {
    return null;
  }
  return trimmed;
}

/**
 * Resuelve la especificación segura y localizada para mostrar un error HTTP en la interfaz.
 * Nunca expone trazas técnicas ni detalles extensos del servidor.
 */
export function resolveHttpErrorSpec(rawStatus: number, customDetail?: string): HttpErrorSpec {
  const status =
    Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;
  const template =
    ERROR_TEMPLATES[status] ?? (status < 500 ? FALLBACK_4XX : FALLBACK_5XX);
  const safeDetail = sanitizeCustomDetail(customDetail);

  return {
    status,
    codeLabel: `ERROR ${status}`,
    title: template.title,
    message: safeDetail ?? template.message,
    suggestion: template.suggestion,
    primaryAction: template.primaryAction,
    ...(template.secondaryAction ? { secondaryAction: template.secondaryAction } : {}),
  };
}
