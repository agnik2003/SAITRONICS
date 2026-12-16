import mongoose from 'mongoose';

const READY_STATE_LABELS: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Connects Mongoose to MongoDB with strict query filtering enabled.
 */
export async function connectDB(uri: string): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  return mongoose.connect(uri);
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
 * Returns a human-readable connection state for health reporting.
 */
export function getDBStatus(): string {
  return READY_STATE_LABELS[mongoose.connection.readyState] ?? 'unknown';
}
