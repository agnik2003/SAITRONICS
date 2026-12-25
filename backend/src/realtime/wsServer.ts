import crypto from 'crypto';
import type http from 'http';
import type net from 'net';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { env, isOriginAllowed } from '../config/env';
import { isDBConnected } from '../config/db';
import { ADMIN_AUTH_COOKIE_NAME, AUTH_COOKIE_NAME } from '../middleware/auth';
import { User, UserRole } from '../models/User';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const STAFF_ROLES = new Set<UserRole>(['owner', 'manager', 'order_staff']);
const WS_PATHS = new Set(['/ws', '/api/ws', '/api/v1/ws']);
const HEARTBEAT_INTERVAL_MS = 30_000;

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

export interface RealtimeEventPayload {
  domain: RealtimeDomain;
  action: string;
  scope?: 'public' | 'admin';
  entityId?: string;
}

interface WsClient {
  id: string;
  socket: net.Socket;
  isAdmin: boolean;
  userId?: string;
  role?: UserRole;
  alive: boolean;
  buffer: Buffer;
}

interface TokenPayload extends JwtPayload {
  sub?: string;
  role?: UserRole;
  tv?: number;
}

const clients = new Set<WsClient>();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(value);
      } catch {
        result[key] = value;
      }
    }
  }
  return result;
}

function encodeFrame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  let header: Buffer;

  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  return Buffer.concat([header, payload]);
}

function sendText(client: WsClient, data: unknown): void {
  if (client.socket.destroyed || !client.socket.writable) return;
  try {
    const payload = Buffer.from(JSON.stringify(data), 'utf8');
    client.socket.write(encodeFrame(0x1, payload));
  } catch {
    clients.delete(client);
  }
}

function sendPong(client: WsClient, payload: Buffer): void {
  if (client.socket.destroyed || !client.socket.writable) return;
  try {
    client.socket.write(encodeFrame(0xA, payload));
  } catch {
    clients.delete(client);
  }
}

function sendPing(client: WsClient): void {
  if (client.socket.destroyed || !client.socket.writable) return;
  try {
    client.socket.write(encodeFrame(0x9, Buffer.alloc(0)));
  } catch {
    clients.delete(client);
  }
}

function closeClient(client: WsClient): void {
  clients.delete(client);
  if (!client.socket.destroyed) {
    try {
      client.socket.write(encodeFrame(0x8, Buffer.alloc(0)));
    } catch {
      // ignore close write errors
    }
    client.socket.destroy();
  }
}

function consumeIncomingFrames(client: WsClient): void {
  while (client.buffer.length >= 2) {
    const firstByte = client.buffer[0];
    const secondByte = client.buffer[1];
    const opcode = firstByte & 0x0f;
    const isMasked = (secondByte & 0x80) !== 0;
    let payloadLen = secondByte & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      if (client.buffer.length < 4) return;
      payloadLen = client.buffer.readUInt16BE(2);
      offset = 4;
    } else if (payloadLen === 127) {
      if (client.buffer.length < 10) return;
      const bigLen = client.buffer.readBigUInt64BE(2);
      if (bigLen > BigInt(1024 * 1024)) {
        closeClient(client);
        return;
      }
      payloadLen = Number(bigLen);
      offset = 10;
    }

    const maskBytesLen = isMasked ? 4 : 0;
    if (client.buffer.length < offset + maskBytesLen + payloadLen) {
      return;
    }

    let payload = client.buffer.subarray(
      offset + maskBytesLen,
      offset + maskBytesLen + payloadLen
    );

    if (isMasked) {
      const mask = client.buffer.subarray(offset, offset + 4);
      const unmasked = Buffer.alloc(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        unmasked[i] = payload[i] ^ mask[i % 4];
      }
      payload = unmasked;
    }

    client.buffer = client.buffer.subarray(offset + maskBytesLen + payloadLen);

    if (opcode === 0x8) {
      closeClient(client);
      return;
    }
    if (opcode === 0x9) {
      client.alive = true;
      sendPong(client, payload);
      continue;
    }
    if (opcode === 0xA) {
      client.alive = true;
      continue;
    }
    if (opcode === 0x1) {
      client.alive = true;
      try {
        const msg = JSON.parse(payload.toString('utf8')) as { type?: string };
        if (msg.type === 'ping') {
          sendText(client, { type: 'pong', timestamp: new Date().toISOString() });
        }
      } catch {
        // ignore malformed client messages
      }
    }
  }
}

async function resolveSocketAuth(
  req: http.IncomingMessage
): Promise<{ isAdmin: boolean; userId?: string; role?: UserRole }> {
  if (!isDBConnected()) {
    return { isAdmin: false };
  }

  const cookies = parseCookies(req.headers.cookie);
  const candidates = [cookies[ADMIN_AUTH_COOKIE_NAME], cookies[AUTH_COOKIE_NAME]].filter(
    (t): t is string => Boolean(t)
  );
  if (candidates.length === 0) {
    return { isAdmin: false };
  }

  for (const token of candidates) {
    try {
      const decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
      if (!decoded.sub) continue;

      const user = await User.findById(decoded.sub).select('role isActive tokenVersion');
      if (!user || !user.isActive) continue;
      if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) continue;

      if (STAFF_ROLES.has(user.role)) {
        return {
          isAdmin: true,
          userId: user._id.toString(),
          role: user.role,
        };
      }
      return {
        isAdmin: false,
        userId: user._id.toString(),
        role: user.role,
      };
    } catch {
      // try next candidate cookie
    }
  }

  return { isAdmin: false };
}

function rejectUpgrade(socket: net.Socket, statusCode: number, reason: string): void {
  if (!socket.destroyed) {
    socket.write(`HTTP/1.1 ${statusCode} ${reason}\r\nConnection: close\r\n\r\n`);
    socket.destroy();
  }
}

export function attachWebSocketServer(server: http.Server): () => void {
  const handleUpgrade = (
    req: http.IncomingMessage,
    socket: net.Socket,
    head: Buffer
  ): void => {
    const rawUrl = req.url || '/';
    const pathname = rawUrl.split('?')[0].replace(/\/+$/, '') || '/';
    if (!WS_PATHS.has(pathname)) {
      rejectUpgrade(socket, 404, 'Not Found');
      return;
    }

    const origin = req.headers.origin;
    if (origin && !isOriginAllowed(origin, env.corsOrigins)) {
      rejectUpgrade(socket, 403, 'Forbidden');
      return;
    }

    const key = req.headers['sec-websocket-key'];
    const upgradeHeader = (req.headers.upgrade || '').toLowerCase();
    if (!key || typeof key !== 'string' || upgradeHeader !== 'websocket') {
      rejectUpgrade(socket, 400, 'Bad Request');
      return;
    }

    void resolveSocketAuth(req)
      .then((auth) => {
        if (socket.destroyed) return;

        const acceptKey = crypto
          .createHash('sha1')
          .update(`${key}${WS_GUID}`)
          .digest('base64');

        socket.write(
          [
            'HTTP/1.1 101 Switching Protocols',
            'Upgrade: websocket',
            'Connection: Upgrade',
            `Sec-WebSocket-Accept: ${acceptKey}`,
            '\r\n',
          ].join('\r\n')
        );

        const client: WsClient = {
          id: crypto.randomUUID(),
          socket,
          isAdmin: auth.isAdmin,
          userId: auth.userId,
          role: auth.role,
          alive: true,
          buffer: head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0),
        };

        clients.add(client);

        socket.on('data', (chunk: Buffer) => {
          client.buffer = Buffer.concat([client.buffer, chunk]);
          consumeIncomingFrames(client);
        });

        socket.on('close', () => {
          clients.delete(client);
        });

        socket.on('error', () => {
          clients.delete(client);
        });

        sendText(client, {
          type: 'connected',
          scope: client.isAdmin ? 'admin' : 'public',
          timestamp: new Date().toISOString(),
        });

        if (client.buffer.length > 0) {
          consumeIncomingFrames(client);
        }
      })
      .catch(() => {
        rejectUpgrade(socket, 500, 'Internal Server Error');
      });
  };

  server.on('upgrade', handleUpgrade);

  const heartbeat = setInterval(() => {
    for (const client of Array.from(clients)) {
      if (!client.alive || client.socket.destroyed) {
        closeClient(client);
        continue;
      }
      client.alive = false;
      sendPing(client);
    }
  }, HEARTBEAT_INTERVAL_MS);
  heartbeat.unref();

  return () => {
    clearInterval(heartbeat);
    server.off('upgrade', handleUpgrade);
    for (const client of Array.from(clients)) {
      closeClient(client);
    }
  };
}

export function broadcastRealtimeEvent(event: RealtimeEventPayload): void {
  const scope = event.scope ?? 'public';
  const message = {
    type: 'invalidate',
    domain: event.domain,
    action: event.action,
    scope,
    entityId: event.entityId,
    timestamp: new Date().toISOString(),
  };

  for (const client of Array.from(clients)) {
    if (scope === 'admin' && !client.isAdmin) continue;
    sendText(client, message);
  }
}

export function getRealtimeStats(): { totalClients: number; adminClients: number } {
  let adminClients = 0;
  for (const client of clients) {
    if (client.isAdmin) adminClients++;
  }
  return {
    totalClients: clients.size,
    adminClients,
  };
}
