import dns from 'dns';
import mongoose from 'mongoose';

const READY_STATE_LABELS: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

const LOOPBACK_DNS = new Set(['127.0.0.1', '::1', '0.0.0.0']);

function ensureSrvDnsServers(uri: string): void {
  if (!uri.startsWith('mongodb+srv://')) return;
  const current = dns.getServers();
  if (current.length === 0 || current.every((server) => LOOPBACK_DNS.has(server))) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
}

/**
 * Connects Mongoose to MongoDB with strict query filtering enabled.
 */
export async function connectDB(uri: string): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  ensureSrvDnsServers(uri);
  return mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
  });
}

/**
 * Gracefully closes the active MongoDB connection.
 */
export async function disconnectDB(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

/**
 * Returns true when Mongoose currently holds an active database connection.
 */
export function isDBConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

/**
 * Returns a human-readable connection state for health reporting.
 */
export function getDBStatus(): string {
  return READY_STATE_LABELS[mongoose.connection.readyState] ?? 'unknown';
}
