const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || '/api/v1';

const BACKEND_OFFLINE_CODES = new Set(['BACKEND_UNAVAILABLE', 'BAD_GATEWAY']);
const GATEWAY_ERROR_STATUSES = new Set([502, 503, 504]);
const DEFAULT_OFFLINE_MESSAGE =
  'Backend server is not reachable. Start the backend server and try again.';

export type BackendConnectionState = 'online' | 'backend_offline' | 'database_offline';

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

let connectionState: BackendConnectionState = 'online';
const availabilityListeners = new Set<(state: BackendConnectionState) => void>();

function setConnectionState(nextState: BackendConnectionState): void {
  if (connectionState === nextState) return;
  connectionState = nextState;
  availabilityListeners.forEach((listener) => {
    try {
      listener(nextState);
    } catch {
      // ignore subscriber errors
    }
  });
}

export function getBackendConnectionState(): BackendConnectionState {
  return connectionState;
}

export function isBackendAvailable(): boolean {
  return connectionState === 'online';
}

export function subscribeBackendConnection(
  listener: (state: BackendConnectionState) => void
): () => void {
  availabilityListeners.add(listener);
  return () => {
    availabilityListeners.delete(listener);
  };
}

function isGatewayUnavailableResponse(status: number, code?: string): boolean {
  if (code && BACKEND_OFFLINE_CODES.has(code)) return true;
  return GATEWAY_ERROR_STATUSES.has(status) && !code;
}

async function parseJsonSafe<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function safeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    setConnectionState('backend_offline');
    throw new ApiClientError(DEFAULT_OFFLINE_MESSAGE, 503, 'BACKEND_UNAVAILABLE');
  }
}

function buildErrorFromResponse(
  status: number,
  payload: ApiEnvelope<unknown> | null,
  fallbackMessage: string
): ApiClientError {
  const code = payload?.error?.code;
  if (code === 'DATABASE_UNAVAILABLE') {
    setConnectionState('database_offline');
    return new ApiClientError(
      payload?.error?.message ||
        'Backend is running, waiting for MongoDB to connect. Try again shortly.',
      status,
      code
    );
  }

  if (isGatewayUnavailableResponse(status, code)) {
    setConnectionState('backend_offline');
    return new ApiClientError(
      payload?.error?.message || DEFAULT_OFFLINE_MESSAGE,
      status,
      code || 'BACKEND_UNAVAILABLE'
    );
  }

  setConnectionState('online');
  const firstDetail = payload?.error?.details?.[0]?.message;
  const msg = firstDetail || payload?.error?.message || fallbackMessage;
  return new ApiClientError(msg, status, code || 'API_ERROR');
}

/**
 * Checks whether the backend API and MongoDB are reachable via the lightweight health endpoint.
 */
export async function probeBackendHealth(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE}/health`, {
      method: 'GET',
      credentials: 'include',
    });
    const payload = await parseJsonSafe<ApiEnvelope<{ status?: string; database?: string }>>(
      response
    );
    if (response.ok && payload?.success) {
      if (payload.data?.database && payload.data.database !== 'connected') {
        setConnectionState('database_offline');
        return false;
      }
      setConnectionState('online');
      return true;
    }
    if (isGatewayUnavailableResponse(response.status, payload?.error?.code)) {
      setConnectionState('backend_offline');
      return false;
    }
    setConnectionState('online');
    return true;
  } catch {
    setConnectionState('backend_offline');
    return false;
  }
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
    csrfPromise = safeFetch(`${API_BASE}/auth/csrf-token`, {
      method: 'GET',
      credentials: 'include',
    })
      .then(async (res) => {
        const json = await parseJsonSafe<ApiEnvelope<{ csrfToken: string }>>(res);
        if (!res.ok || !json?.data?.csrfToken) {
          throw buildErrorFromResponse(
            res.status,
            json,
            'Failed to initialize CSRF protection'
          );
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

  const response = await safeFetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  const payload = await parseJsonSafe<ApiEnvelope<T>>(response);

  if (!response.ok || !payload?.success) {
    if (
      typeof window !== 'undefined' &&
      response.status === 401 &&
      path.startsWith('/admin/') &&
      !path.startsWith('/admin/auth/')
    ) {
      window.dispatchEvent(new CustomEvent('saitronics:admin-unauthorized'));
    }
    throw buildErrorFromResponse(response.status, payload, `Request failed (${response.status})`);
  }

  setConnectionState('online');
  return {
    data: payload.data as T,
    message: payload.message,
  };
}

/**
 * Downloads a binary/CSV response with credentials and throws ApiClientError on JSON error.
 */
export async function downloadApiFile(
  path: string,
  filename: string,
  headers?: HeadersInit
): Promise<void> {
  const response = await safeFetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    const payload = await parseJsonSafe<ApiEnvelope<unknown>>(response);
    throw buildErrorFromResponse(response.status, payload, `Download failed (${response.status})`);
  }

  setConnectionState('online');
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Fetches server-rendered HTML (e.g., Tax Invoice or Packing Slip) and opens it for printing.
 */
export async function openPrintableApiDocument(
  path: string,
  headers?: HeadersInit
): Promise<void> {
  const response = await safeFetch(`${API_BASE}${path}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    const payload = await parseJsonSafe<ApiEnvelope<unknown>>(response);
    throw buildErrorFromResponse(
      response.status,
      payload,
      `Unable to load printable document (${response.status})`
    );
  }

  setConnectionState('online');
  const html = await response.text();
  const printWindow = window.open('', '_blank');
  if (printWindow) {
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  } else {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}
