import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { Brand } from '../models/Brand';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { StockAdjustment } from '../models/StockAdjustment';
import { SEED_BRANDS, SEED_CATEGORIES, SEED_PRODUCTS } from './catalogSeedData';

/**
 * Seeds categories, brands, and products idempotently when the catalog is empty.
 */
export async function seedCatalogIfEmpty(): Promise<{ seeded: boolean; count: number }> {
  const existingCount = await Product.countDocuments();
  if (existingCount > 0) {
    return { seeded: false, count: existingCount };
  }

  for (const cat of SEED_CATEGORIES) {
    await Category.updateOne({ slug: cat.slug }, { $setOnInsert: cat }, { upsert: true });
  }

  for (const brand of SEED_BRANDS) {
    await Brand.updateOne({ slug: brand.slug }, { $setOnInsert: brand }, { upsert: true });
  }

  const [allCategories, allBrands] = await Promise.all([Category.find(), Brand.find()]);
  const catMap = new Map(allCategories.map((c) => [c.slug.toLowerCase(), c._id]));
  const brandMap = new Map(allBrands.map((b) => [b.name.toLowerCase(), b._id]));

  let inserted = 0;
  for (const item of SEED_PRODUCTS) {
    const stockCount = item.variants.reduce((sum, v) => sum + v.stockCount, 0);
    const created = await Product.create({
      ...item,
      categoryId: catMap.get(item.category.toLowerCase()),
      brandId: brandMap.get(item.brand.toLowerCase()),
      stockCount,
      inStock: stockCount > 0,
    });
    inserted++;

    await StockAdjustment.create({
      productId: created._id,
      productName: created.name,
      change: stockCount,
      reason: 'Restock',
      resultingQuantity: stockCount,
      note: 'Initial showroom opening inventory verification',
      actorName: 'System Seed',
    });
  }

  return { seeded: true, count: inserted };
}

if (require.main === module) {
  (async () => {
    await connectDB(env.MONGODB_URI);
    const result = await seedCatalogIfEmpty();
    console.log(
      result.seeded
        ? `[Saitronics Seed] Seeded ${result.count} catalog products.`
        : `[Saitronics Seed] Catalog already contains ${result.count} products; skipped.`
    );
    await disconnectDB();
    process.exit(0);
  })().catch(async (err) => {
    console.error('[Saitronics Seed] Catalog seed failed:', err);
    await disconnectDB();
    process.exit(1);
  });
}
