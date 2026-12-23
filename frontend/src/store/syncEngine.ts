import toast from 'react-hot-toast';

export type RealtimeDomain =
  | 'products'
  | 'categories'
  | 'brands'
  | 'inventory'
  | 'cms'
  | 'settings'
  | 'orders'
  | 'coupons'
  | 'reviews'
  | 'customers'
  | 'inquiries'
  | 'staff'
  | 'recommendations';

export type WsConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

export interface RealtimeInvalidationEvent {
  type: 'invalidate';
  domain: RealtimeDomain;
  action: string;
  scope: 'public' | 'admin';
  entityId?: string;
  timestamp: string;
}

type RehydrateFn = () => void | Promise<void>;
type InvalidationListener = (event: RealtimeInvalidationEvent) => void;
type StatusListener = (status: WsConnectionStatus) => void;

const rehydrateRegistry: Record<string, RehydrateFn> = {};
const invalidationListeners = new Set<InvalidationListener>();
const statusListeners = new Set<StatusListener>();

let isInitialized = false;
let socket: WebSocket | null = null;
let wsStatus: WsConnectionStatus = 'connecting';
let reconnectAttempt = 0;
let reconnectTimer: number | null = null;
let pingTimer: number | null = null;

function setWsStatus(next: WsConnectionStatus) {
  if (wsStatus === next) return;
  wsStatus = next;
  statusListeners.forEach((listener) => {
    try {
      listener(next);
    } catch {
      // ignore subscriber error
    }
  });
}

export function getWsConnectionStatus(): WsConnectionStatus {
  return wsStatus;
}

export function subscribeWsStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  listener(wsStatus);
  return () => {
    statusListeners.delete(listener);
  };
}

export function subscribeRealtimeInvalidation(listener: InvalidationListener): () => void {
  invalidationListeners.add(listener);
  return () => {
    invalidationListeners.delete(listener);
  };
}

function resolveWebSocketUrl(): string {
  const explicitWs = import.meta.env.VITE_WS_URL as string | undefined;
  if (explicitWs) return explicitWs;

  const apiUrl = import.meta.env.VITE_API_URL as string | undefined;
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    const parsed = new URL(apiUrl);
    const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProtocol}//${parsed.host}/ws`;
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

function clearTimers() {
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (pingTimer !== null) {
    window.clearInterval(pingTimer);
    pingTimer = null;
  }
}

function scheduleReconnect() {
  if (reconnectTimer !== null) return;
  const delayMs = Math.min(10000, 1000 * Math.pow(2, Math.min(reconnectAttempt, 4)));
  reconnectAttempt += 1;
  setWsStatus('reconnecting');
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null;
    connectSocket();
  }, delayMs);
}

function emitInvalidation(event: RealtimeInvalidationEvent) {
  invalidationListeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // ignore listener errors
    }
  });
}

function connectSocket() {
  if (typeof window === 'undefined') return;
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    return;
  }

  clearTimers();
  setWsStatus(reconnectAttempt > 0 ? 'reconnecting' : 'connecting');

  let ws: WebSocket;
  try {
    ws = new WebSocket(resolveWebSocketUrl());
  } catch {
    scheduleReconnect();
    return;
  }

  socket = ws;

  ws.onopen = () => {
    reconnectAttempt = 0;
    setWsStatus('connected');
    pingTimer = window.setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: 'ping' }));
        } catch {
          // ignore send errors
        }
      }
    }, 25000);
  };

  ws.onmessage = (msgEvent) => {
    try {
      const parsed = JSON.parse(String(msgEvent.data)) as
        | RealtimeInvalidationEvent
        | { type: 'connected' | 'pong' };
      if (parsed.type === 'invalidate') {
        emitInvalidation(parsed);
      }
    } catch {
      // ignore malformed frames
    }
  };

  ws.onclose = () => {
    if (socket === ws) {
      socket = null;
    }
    clearTimers();
    scheduleReconnect();
  };

  ws.onerror = () => {
    try {
      ws.close();
    } catch {
      // ignore close errors
    }
  };
}

/**
 * Forces a clean WebSocket reconnect so newly-set or cleared auth cookies
 * upgrade/downgrade the socket's admin scope immediately.
 */
export function reconnectRealtimeSocket() {
  if (typeof window === 'undefined') return;
  clearTimers();
  reconnectAttempt = 0;
  if (socket) {
    const prev = socket;
    socket = null;
    prev.onclose = null;
    prev.onerror = null;
    try {
      prev.close();
    } catch {
      // ignore
    }
  }
  connectSocket();
}

export function registerStoreForSync(storageKey: string, rehydrate: RehydrateFn) {
  rehydrateRegistry[storageKey] = rehydrate;
}

/**
 * Initializes WebSocket live synchronization and legacy cross-tab storage listeners.
 */
export function initLiveSync() {
  if (typeof window === 'undefined' || isInitialized) return;
  isInitialized = true;

  connectSocket();

  window.addEventListener('online', () => {
    reconnectRealtimeSocket();
  });

  window.addEventListener('storage', (event: StorageEvent) => {
    if (!event.key) return;

    const rehydrate = rehydrateRegistry[event.key];
    if (rehydrate) {
      try {
        rehydrate();
      } catch (err) {
        console.warn(`[SAITRONICS Sync Engine] Failed to rehydrate store for key: ${event.key}`, err);
      }
    }
  });
}

/**
 * Defensive wrapper around localStorage writes with quota error detection
 */
export function safeStorageSet(key: string, value: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error: unknown) {
    const err = error as { name?: string; code?: number };
    if (
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22
    ) {
      toast.error('Local storage capacity exceeded! Please remove some custom uploaded images in Admin Settings.');
    } else {
      toast.error(`Storage write failed for ${key}.`);
    }
    console.error(`[SAITRONICS Storage Error] Failed writing ${key}`, error);
    return false;
  }
}

/**
 * Safe JSON parser with fallback seed data
 */
export function safeStorageParse<T>(data: string | null, fallback: T): T {
  if (!data) return fallback;
  try {
    return JSON.parse(data);
  } catch {
    console.warn('[SAITRONICS Storage Warning] Corrupted data detected, reverting to clean demo state.');
    return fallback;
  }
}
