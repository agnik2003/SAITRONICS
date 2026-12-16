import { createApp } from './app';
import { connectDB, disconnectDB } from './config/db';
import { env } from './config/env';
import { seedCatalogIfEmpty } from './seed/seedCatalog';
import { seedCmsIfEmpty } from './seed/seedCms';
import { seedCouponsIfEmpty } from './seed/seedCoupons';
import { seedOwnerFromEnv } from './seed/seedOwner';
import { seedRecommendationsIfEmpty } from './seed/seedRecommendations';
import { seedReviewsIfEmpty } from './seed/seedReviews';

async function bootstrap(): Promise<void> {
  process.env.TZ = env.TZ;

  await connectDB(env.MONGODB_URI);
  console.log(`[Saitronics API] Connected to MongoDB`);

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
