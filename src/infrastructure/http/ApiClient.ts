import type { TokenStorePort } from '../../application/ports/operations';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: string = 'API_ERROR',
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
  auth?: boolean;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const REMOTE_TIMEOUT_MS = 35_000;

export function resolveApiBaseUrl(explicitBaseUrl?: string): string {
  if (explicitBaseUrl !== undefined) {
    return explicitBaseUrl.trim().replace(/\/+$/, '');
  }
  const rawEnv = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_URL;
  return typeof rawEnv === 'string' ? rawEnv.trim().replace(/\/+$/, '') : '';
}

export class ApiClient {
  private readonly baseUrl: string;

  constructor(
    baseUrl?: string,
    private readonly tokenStore?: TokenStorePort,
  ) {
    this.baseUrl = resolveApiBaseUrl(baseUrl);
  }

  private buildUrl(path: string): string {
    const cleanBase = this.baseUrl.replace(/\/+$/, '');
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${cleanBase}${cleanPath}`;
  }

  async request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const method = options.method ?? 'GET';
    const timeoutMs =
      options.timeoutMs ?? (this.baseUrl.length > 0 ? REMOTE_TIMEOUT_MS : DEFAULT_TIMEOUT_MS);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (options.auth !== false && this.tokenStore) {
      const token = this.tokenStore.getToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }

    try {
      const response = await fetch(this.buildUrl(path), {
        method,
        headers,
        credentials: 'include',
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') ?? '';
      const isJson = contentType.includes('application/json');
      const payload: unknown = isJson ? await response.json() : await response.text();

      if (!response.ok) {
        let message = `Error HTTP ${response.status}`;
        let code = 'API_ERROR';
        if (payload && typeof payload === 'object') {
          const errObj = payload as { message?: unknown; error?: unknown };
          if (typeof errObj.message === 'string' && errObj.message.trim().length > 0) {
            message = errObj.message;
          }
          if (typeof errObj.error === 'string' && errObj.error.trim().length > 0) {
            code = errObj.error;
          }
        }
        throw new ApiError(response.status, message, code);
      }

      return payload as T;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError(408, 'La solicitud al servidor excedió el tiempo de espera.', 'TIMEOUT');
      }
      throw new ApiError(
        0,
        err instanceof Error ? err.message : 'No se pudo conectar con el servidor.',
        'NETWORK_ERROR',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async probeHealth(timeoutMs = 1200): Promise<boolean> {
    try {
      const res = await this.request<{ status?: string }>('/api/health', {
        method: 'GET',
        timeoutMs,
        auth: false,
      });
      return res?.status === 'ok';
    } catch {
      return false;
    }
  }
}
