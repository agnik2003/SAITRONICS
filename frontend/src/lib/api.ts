const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || '/api/v1';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data?: T;
  error?: {
    code?: string;
    message?: string;
    details?: Array<{ field?: string; message: string }>;
  };
}

function getCookie(name: string): string | null {
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

let csrfPromise: Promise<string> | null = null;

/**
 * Ensures a CSRF cookie & token are available before mutating API calls.
 */
export async function ensureCsrfToken(): Promise<string> {
  const existing = getCookie('saitronics_csrf');
  if (existing) return existing;

  if (!csrfPromise) {
    csrfPromise = fetch(`${API_BASE}/auth/csrf-token`, {
      method: 'GET',
      credentials: 'include',
    })
      .then(async (res) => {
        const json = (await res.json()) as ApiEnvelope<{ csrfToken: string }>;
        if (!res.ok || !json.data?.csrfToken) {
          throw new ApiClientError('Failed to initialize CSRF protection', res.status);
        }
        return json.data.csrfToken;
      })
      .finally(() => {
        csrfPromise = null;
      });
  }

  return csrfPromise;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Typed fetch wrapper with httpOnly cookie credentials and automatic CSRF headers.
 */
export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<{ data: T; message?: string }> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (options.body && !headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (MUTATING_METHODS.has(method)) {
    const csrfToken = await ensureCsrfToken();
    headers.set('X-CSRF-Token', csrfToken);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!response.ok || !payload?.success) {
    const firstDetail = payload?.error?.details?.[0]?.message;
    const msg = firstDetail || payload?.error?.message || `Request failed (${response.status})`;
    throw new ApiClientError(msg, response.status, payload?.error?.code || 'API_ERROR');
  }

  return {
    data: payload.data as T,
    message: payload.message,
  };
}
