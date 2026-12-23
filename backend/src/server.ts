import mongoose from 'mongoose';
import { createApp } from './app';
import { connectDB, disconnectDB, isDBConnected } from './config/db';
import { env } from './config/env';
import { attachWebSocketServer } from './realtime/wsServer';
import { seedCatalogIfEmpty } from './seed/seedCatalog';
import { seedCmsIfEmpty } from './seed/seedCms';
import { seedCouponsIfEmpty } from './seed/seedCoupons';
import { seedOwnerFromEnv } from './seed/seedOwner';
import { seedRecommendationsIfEmpty } from './seed/seedRecommendations';
import { seedReviewsIfEmpty } from './seed/seedReviews';
import { warmSmtpPool } from './services/mail.service';
import { processPendingAdminOrderNotifications } from './services/notification.service';
import { processPendingInquiryNotifications } from './services/inquiry.service';
import { releaseExpiredReservations } from './services/order.service';

const DB_RETRY_INTERVAL_MS = 5000;
const RESERVATION_SWEEP_INTERVAL_MS = 60 * 1000;

function formatMongoTarget(uri: string): string {
  try {
    const parsed = new URL(uri);
    const dbName = parsed.pathname.replace(/^\//, '') || 'default';
    return `${parsed.protocol}//${parsed.host}/${dbName}`;
  } catch {
    return 'configured MONGODB_URI';
  }
}

async function runStartupSeeds(): Promise<void> {
  const seeded = await seedOwnerFromEnv();
  if (seeded) {
    console.log(`[Saitronics API] Super Admin (Owner) seeded from .env`);
  }

  const catalogSeed = await seedCatalogIfEmpty();
  if (catalogSeed.seeded) {
    console.log(`[Saitronics API] Seeded ${catalogSeed.count} initial catalog products`);
  }

  const cmsSeed = await seedCmsIfEmpty();
  if (cmsSeed.contentSeeded || cmsSeed.settingsSeeded) {
    console.log(`[Saitronics API] Initialized storefront CMS & showroom settings`);
  }

  const couponSeed = await seedCouponsIfEmpty();
  if (couponSeed.seeded) {
    console.log(`[Saitronics API] Seeded ${couponSeed.count} initial coupons`);
  }

  const reviewSeed = await seedReviewsIfEmpty();
  if (reviewSeed.seeded) {
    console.log(`[Saitronics API] Seeded ${reviewSeed.count} initial product reviews`);
  }

  const recommendationSeed = await seedRecommendationsIfEmpty();
  if (recommendationSeed.seeded) {
    console.log(`[Saitronics API] Initialized Help Me Choose recommendation rules & questions`);
  }
}

async function bootstrap(): Promise<void> {
  process.env.TZ = env.TZ;

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(
      `[Saitronics API] Listening on port ${env.PORT} (${env.NODE_ENV}, TZ=${env.TZ})`
    );
  });
  const detachWebSocket = attachWebSocketServer(server);

  let isShuttingDown = false;
  let hasSeeded = false;
  let wasConnected = false;
  let isConnecting = false;
  let retryTimer: NodeJS.Timeout | null = null;
  let reservationTimer: NodeJS.Timeout | null = null;
  let isSweepingReservations = false;
  let loggedWaiting = false;

  const startReservationSweeper = (): void => {
    if (reservationTimer) return;
    reservationTimer = setInterval(() => {
      if (isShuttingDown || isSweepingReservations || !isDBConnected()) return;
      isSweepingReservations = true;
      void Promise.allSettled([
        releaseExpiredReservations(),
        processPendingAdminOrderNotifications(),
        processPendingInquiryNotifications(),
      ])
        .catch((err) => {
          console.error(
            '[Saitronics API] Background sweeper error:',
            err instanceof Error ? err.message : err
          );
        })
        .finally(() => {
          isSweepingReservations = false;
        });
    }, RESERVATION_SWEEP_INTERVAL_MS);
    reservationTimer.unref();
  };

  const scheduleRetry = (): void => {
    if (isShuttingDown || retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void ensureDatabaseConnected();
  void warmSmtpPool();
    }, DB_RETRY_INTERVAL_MS);
  };

  const ensureDatabaseConnected = async (): Promise<void> => {
    if (isShuttingDown || isConnecting || isDBConnected()) return;
    isConnecting = true;
    try {
      await connectDB(env.MONGODB_URI);
      wasConnected = true;
      loggedWaiting = false;
      console.log(`[Saitronics API] Connected to MongoDB (${formatMongoTarget(env.MONGODB_URI)})`);

      if (!hasSeeded) {
        await runStartupSeeds();
        hasSeeded = true;
      }
      startReservationSweeper();
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown connection error';
      if (!loggedWaiting) {
        loggedWaiting = true;
        console.warn(
          `[Saitronics API] MongoDB not reachable at ${formatMongoTarget(env.MONGODB_URI)} (${reason}). Retrying every ${DB_RETRY_INTERVAL_MS / 1000}s...`
        );
      }
      scheduleRetry();
    } finally {
      isConnecting = false;
    }
  };

  mongoose.connection.on('disconnected', () => {
    if (isShuttingDown || !wasConnected) return;
    wasConnected = false;
    console.warn('[Saitronics API] MongoDB disconnected. Reconnecting automatically...');
    scheduleRetry();
  });

  void ensureDatabaseConnected();
  void warmSmtpPool();

  const shutdown = async (signal: string): Promise<void> => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (reservationTimer) {
      clearInterval(reservationTimer);
      reservationTimer = null;
    }
    console.log(`[Saitronics API] Received ${signal}, shutting down gracefully...`);
    detachWebSocket();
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
