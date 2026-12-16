import { createApp } from './app';
import { connectDB, disconnectDB } from './config/db';
import { env } from './config/env';

async function bootstrap(): Promise<void> {
  process.env.TZ = env.TZ;

  await connectDB(env.MONGODB_URI);
  console.log(`[Saitronics API] Connected to MongoDB`);

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(
      `[Saitronics API] Listening on port ${env.PORT} (${env.NODE_ENV}, TZ=${env.TZ})`
    );
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`[Saitronics API] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

bootstrap().catch((error) => {
  console.error('[Saitronics API] Fatal startup error:', error);
  process.exit(1);
});
